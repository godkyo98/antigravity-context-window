/**
 * Context Window sidecar backend for Antigravity Desktop.
 *
 * Reads the active conversation's transcript.jsonl (read-only):
 *   <appData>/brain/<conversationId>/.system_generated/logs/transcript.jsonl
 * Extracts per-step token telemetry (input_tokens, cache_read_tokens,
 * output_tokens, model, tool_calls) and serves a lightweight JSON API + UI.
 */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ID_RE = /^[0-9a-f-]{8,}$/i;
const FIXED_PORT = Number(process.env.CONTEXT_WINDOW_PORT || 47890);
const BOOT_ID = Date.now().toString(36);
const STARTUP_MTIME = statOf(__filename).mtime;

const STATIC = {
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8'],
  '/logo.svg': ['../../assets/logo.svg', 'image/svg+xml; charset=utf-8'],
  '/favicon.ico': ['../../assets/logo.svg', 'image/svg+xml; charset=utf-8'],
};

function safeReaddir(p) {
  try {
    return readdirSync(p);
  } catch {
    return [];
  }
}

function statOf(p) {
  try {
    const s = statSync(p);
    return { mtime: s.mtimeMs, size: s.size, ino: s.ino };
  } catch {
    return { mtime: 0, size: -1, ino: 0 };
  }
}

function findAppDataDirs() {
  const dirs = [];
  const seen = new Set();
  const pushIfBrain = (d) => {
    if (!d || seen.has(d)) return;
    if (existsSync(join(d, 'brain'))) {
      seen.add(d);
      dirs.push(d);
    }
  };

  const execData = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR;
  if (execData) {
    for (let d = execData; d !== dirname(d); d = dirname(d)) {
      if (basename(d) === 'sidecar_data') {
        pushIfBrain(dirname(d));
        break;
      }
    }
  }
  if (process.env.ANTIGRAVITY_APP_DATA_DIR) {
    pushIfBrain(process.env.ANTIGRAVITY_APP_DATA_DIR);
  }
  if (dirs.length) return dirs;

  const root = join(homedir(), '.gemini');
  for (const name of safeReaddir(root).sort()) {
    pushIfBrain(join(root, name));
  }
  return dirs;
}

function findTranscriptPath(conv) {
  if (!conv || !ID_RE.test(conv)) return null;
  for (const appData of findAppDataDirs()) {
    const p = join(appData, 'brain', conv, '.system_generated', 'logs', 'transcript.jsonl');
    if (existsSync(p)) return p;
  }
  return null;
}

function prefsFilePath() {
  const base =
    process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR ||
    join(__dirname, '.data');
  return join(base, 'prefs.json');
}

function historyFilePath() {
  return join(dirname(prefsFilePath()), 'quota-history.json');
}

const MAX_HISTORY_ITEMS = 120;
let historyVersion = 1;

function loadHistory() {
  try {
    const raw = JSON.parse(readFileSync(historyFilePath(), 'utf-8'));
    return Array.isArray(raw) ? raw.slice(0, MAX_HISTORY_ITEMS) : [];
  } catch {
    return [];
  }
}

function saveHistory(list) {
  const trimmed = Array.isArray(list) ? list.slice(0, MAX_HISTORY_ITEMS) : [];
  const file = historyFilePath();
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(trimmed, null, 2), 'utf-8');
    historyVersion += 1;
  } catch {
    // Ignore write failure in read-only environments.
  }
  return trimmed;
}

const PLAN_PRESETS = {
  free: { label: 'Free', has5h: false, hasClaudeGpt: false, target5h: 1_000_000, target7d: 1_000_000, cgpt5h: 0, cgpt7d: 0 },
  plus: { label: 'Google AI Plus', has5h: true, hasClaudeGpt: true, target5h: 5_000_000, target7d: 20_000_000, cgpt5h: 500_000, cgpt7d: 1_000_000 },
  pro: { label: 'Google AI Pro', has5h: true, hasClaudeGpt: true, target5h: 10_000_000, target7d: 40_000_000, cgpt5h: 750_000, cgpt7d: 1_750_000 },
  ultra: { label: 'Google AI Ultra', has5h: true, hasClaudeGpt: true, target5h: 50_000_000, target7d: 200_000_000, cgpt5h: 3_500_000, cgpt7d: 8_750_000 },
};

const DEFAULT_PREFS = {
  lang: 'vi',
  agentLang: 'auto',
  theme: 'auto',
  plan: 'pro',
  planConfigured: false,
  warnPct: 75,
  critPct: 90,
  rolling5hTarget: PLAN_PRESETS.pro.target5h,
  cycleResetAtMs: 0,
  weeklyTarget: PLAN_PRESETS.pro.target7d,
  weeklyResetAtMs: 0,
  weeklyCutoffMs: 0,
  cal5h: null,
  cal7d: null,
  cgpt5hTarget: PLAN_PRESETS.pro.cgpt5h,
  cgptCycleResetAtMs: 0,
  cgptWeeklyTarget: PLAN_PRESETS.pro.cgpt7d,
  cgptWeeklyResetAtMs: 0,
  cgptWeeklyCutoffMs: 0,
  cgptCal5h: null,
  cgptCal7d: null,
  bgImage: '',
  modelLimits: {},
  activeAccountId: 'main',
  accounts: null,
};

const ACCOUNT_QUOTA_KEYS = [
  'plan',
  'planConfigured',
  'rolling5hTarget',
  'cycleResetAtMs',
  'weeklyTarget',
  'weeklyResetAtMs',
  'weeklyCutoffMs',
  'cal5h',
  'cal7d',
  'cgpt5hTarget',
  'cgptCycleResetAtMs',
  'cgptWeeklyTarget',
  'cgptWeeklyResetAtMs',
  'cgptWeeklyCutoffMs',
  'cgptCal5h',
  'cgptCal7d',
];

let prefsVersion = 1;
const VALID_THEMES = new Set(['auto', 'light', 'midnight']);
const VALID_PLANS = new Set(['free', 'plus', 'pro', 'ultra']);
const VALID_AGENT_LANGS = new Set(['auto', 'vi', 'en', 'ja', 'ko', 'zh']);
function normalizeTheme(t) {
  if (VALID_THEMES.has(t)) return t;
  // Migrate legacy 4-theme values to auto system sync
  return 'auto';
}
function sanitizeCal(c) {
  if (!c || typeof c !== 'object') return null;
  const tokens = Number(c.tokens);
  const leftPct = Number(c.leftPct);
  const resetAtMs = Number(c.resetAtMs) || 0;
  if (!Number.isFinite(tokens) || tokens < 0 || !Number.isFinite(leftPct) || leftPct < 0 || leftPct > 100) {
    return null;
  }
  return { tokens: Math.round(tokens), leftPct, resetAtMs: Math.round(resetAtMs) };
}
function pickTargetNum(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 10_000 ? Math.round(n) : fallback;
}
function pickResetNum(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}
function sanitizeSpans(spans, fallbackStart = 0) {
  if (!Array.isArray(spans) || !spans.length) return [[fallbackStart, null]];
  const out = [];
  for (const item of spans) {
    if (!Array.isArray(item) || item.length < 1) continue;
    const s = Number(item[0]);
    const e = item[1] === null || item[1] === undefined ? null : Number(item[1]);
    if (!Number.isFinite(s) || s < 0) continue;
    if (e !== null && (!Number.isFinite(e) || e <= s)) continue;
    out.push([Math.round(s), e === null ? null : Math.round(e)]);
  }
  return out.length ? out : [[fallbackStart, null]];
}
function sanitizeAccountProfile(id, raw, fallbackQuota = DEFAULT_PREFS) {
  const plan = VALID_PLANS.has(raw?.plan) ? raw.plan : (VALID_PLANS.has(fallbackQuota?.plan) ? fallbackQuota.plan : 'pro');
  const pPreset = PLAN_PRESETS[plan] || PLAN_PRESETS.pro;
  const nameRaw = typeof raw?.name === 'string' ? raw.name.trim().slice(0, 32) : '';
  return {
    id,
    name: nameRaw || (id === 'main' ? 'Nick chính' : id),
    plan,
    planConfigured: typeof raw?.planConfigured === 'boolean' ? raw.planConfigured : Boolean(fallbackQuota?.planConfigured),
    rolling5hTarget: pickTargetNum(raw?.rolling5hTarget, pPreset.target5h),
    cycleResetAtMs: pickResetNum(raw?.cycleResetAtMs),
    weeklyTarget: pickTargetNum(raw?.weeklyTarget, pPreset.target7d),
    weeklyResetAtMs: pickResetNum(raw?.weeklyResetAtMs),
    weeklyCutoffMs: pickResetNum(raw?.weeklyCutoffMs),
    cal5h: sanitizeCal(raw?.cal5h),
    cal7d: sanitizeCal(raw?.cal7d),
    cgpt5hTarget: pickTargetNum(raw?.cgpt5hTarget, pPreset.cgpt5h),
    cgptCycleResetAtMs: pickResetNum(raw?.cgptCycleResetAtMs),
    cgptWeeklyTarget: pickTargetNum(raw?.cgptWeeklyTarget, pPreset.cgpt7d),
    cgptWeeklyResetAtMs: pickResetNum(raw?.cgptWeeklyResetAtMs),
    cgptWeeklyCutoffMs: pickResetNum(raw?.cgptWeeklyCutoffMs),
    cgptCal5h: sanitizeCal(raw?.cgptCal5h),
    cgptCal7d: sanitizeCal(raw?.cgptCal7d),
    spans: sanitizeSpans(raw?.spans, 0),
  };
}
function mirrorActiveAccount(prefsObj) {
  const acc = prefsObj.accounts?.[prefsObj.activeAccountId];
  if (!acc) return prefsObj;
  for (const k of ACCOUNT_QUOTA_KEYS) {
    prefsObj[k] = acc[k] ?? DEFAULT_PREFS[k];
  }
  return prefsObj;
}
function activeAccountProfile(prefs) {
  const id = prefs?.activeAccountId || 'main';
  return prefs?.accounts?.[id] || null;
}
function activeAccountSpans(prefs) {
  return activeAccountProfile(prefs)?.spans || null;
}
function stepOwnedBySpans(ms, spans) {
  if (!Array.isArray(spans) || !spans.length) return true;
  for (let i = 0; i < spans.length; i += 1) {
    const [s, e] = spans[i];
    if (ms >= s && (e === null || ms < e)) return true;
  }
  return false;
}
function buildDefaultPrefs() {
  const main = sanitizeAccountProfile('main', { ...DEFAULT_PREFS, name: 'Nick chính', spans: [[0, null]] }, DEFAULT_PREFS);
  return mirrorActiveAccount({
    ...DEFAULT_PREFS,
    modelLimits: {},
    activeAccountId: 'main',
    accounts: { main },
  });
}
function loadPrefs() {
  const file = prefsFilePath();
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf-8'));
    const plan = VALID_PLANS.has(parsed?.plan) ? parsed.plan : 'pro';
    const baseQuota = {
      plan,
      planConfigured: Boolean(parsed?.planConfigured),
      rolling5hTarget: pickTargetNum(parsed?.rolling5hTarget, PLAN_PRESETS[plan]?.target5h || PLAN_PRESETS.pro.target5h),
      cycleResetAtMs: pickResetNum(parsed?.cycleResetAtMs),
      weeklyTarget: pickTargetNum(parsed?.weeklyTarget, PLAN_PRESETS[plan]?.target7d || PLAN_PRESETS.pro.target7d),
      weeklyResetAtMs: pickResetNum(parsed?.weeklyResetAtMs),
      weeklyCutoffMs: pickResetNum(parsed?.weeklyCutoffMs),
      cal5h: sanitizeCal(parsed?.cal5h),
      cal7d: sanitizeCal(parsed?.cal7d),
      cgpt5hTarget: pickTargetNum(parsed?.cgpt5hTarget, PLAN_PRESETS[plan]?.cgpt5h || PLAN_PRESETS.pro.cgpt5h),
      cgptCycleResetAtMs: pickResetNum(parsed?.cgptCycleResetAtMs),
      cgptWeeklyTarget: pickTargetNum(parsed?.cgptWeeklyTarget, PLAN_PRESETS[plan]?.cgpt7d || PLAN_PRESETS.pro.cgpt7d),
      cgptWeeklyResetAtMs: pickResetNum(parsed?.cgptWeeklyResetAtMs),
      cgptWeeklyCutoffMs: pickResetNum(parsed?.cgptWeeklyCutoffMs),
      cgptCal5h: sanitizeCal(parsed?.cgptCal5h),
      cgptCal7d: sanitizeCal(parsed?.cgptCal7d),
    };
    const accounts = {};
    if (parsed?.accounts && typeof parsed.accounts === 'object' && Object.keys(parsed.accounts).length > 0) {
      for (const [k, raw] of Object.entries(parsed.accounts)) {
        const cleanId = String(k || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
        if (!cleanId) continue;
        accounts[cleanId] = sanitizeAccountProfile(cleanId, raw, baseQuota);
      }
    }
    if (!Object.keys(accounts).length) {
      accounts.main = sanitizeAccountProfile('main', { ...baseQuota, name: 'Nick chính', spans: [[0, null]] }, baseQuota);
    }
    const activeAccountId = accounts[parsed?.activeAccountId] ? parsed.activeAccountId : Object.keys(accounts)[0];
    return mirrorActiveAccount({
      lang: parsed?.lang === 'en' ? 'en' : 'vi',
      agentLang: VALID_AGENT_LANGS.has(parsed?.agentLang) ? parsed.agentLang : 'auto',
      theme: normalizeTheme(parsed?.theme),
      warnPct: clampPct(parsed?.warnPct, 75),
      critPct: clampPct(parsed?.critPct, 90),
      bgImage: typeof parsed?.bgImage === 'string' ? parsed.bgImage.slice(0, 500) : '',
      modelLimits:
        parsed?.modelLimits && typeof parsed.modelLimits === 'object'
          ? parsed.modelLimits
          : {},
      activeAccountId,
      accounts,
    });
  } catch {
    return buildDefaultPrefs();
  }
}

function writePrefsFile(next) {
  const file = prefsFilePath();
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(next, null, 2), 'utf-8');
    prefsVersion += 1;
  } catch {
    // Ignore write failure in read-only environments.
  }
  try {
    const hookCfgDir = join(__dirname, '.data');
    mkdirSync(hookCfgDir, { recursive: true });
    writeFileSync(join(hookCfgDir, 'agent-lang.json'), JSON.stringify({ agentLang: next.agentLang, updatedAt: Date.now() }), 'utf-8');
  } catch {
    // Ignore if plugin folder is read-only.
  }
  return next;
}

function savePrefs(patch) {
  const cur = loadPrefs();
  const nextAccounts = {};
  for (const [id, acc] of Object.entries(cur.accounts || {})) {
    nextAccounts[id] = { ...acc, spans: acc.spans.map((sp) => [...sp]) };
  }
  const activeId = nextAccounts[patch?.activeAccountId] ? patch.activeAccountId : cur.activeAccountId;
  const curAcc = nextAccounts[activeId] || sanitizeAccountProfile(activeId, cur, DEFAULT_PREFS);
  const nextPlan = VALID_PLANS.has(patch?.plan) ? patch.plan : curAcc.plan;
  const preset = patch?.plan && PLAN_PRESETS[patch.plan] ? PLAN_PRESETS[patch.plan] : null;
  const resolveTarget = (tKey, pKey) => {
    const val = Number(patch?.[tKey]);
    if (patch?.[tKey] !== undefined && Number.isFinite(val) && val >= 10_000) return Math.round(val);
    return preset?.[pKey] ?? curAcc[tKey];
  };
  const resolveReset = (rKey) => {
    const val = Number(patch?.[rKey]);
    if (patch?.[rKey] !== undefined && Number.isFinite(val) && val >= 0) return Math.round(val);
    return curAcc[rKey];
  };
  const resolveCutoff = (cKey, rKey) => {
    if (patch?.[cKey] !== undefined) {
      const val = Number(patch[cKey]);
      return Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
    }
    const resetShifted = patch?.[rKey] !== undefined && Math.abs((Number(patch[rKey]) || 0) - curAcc[rKey]) > 120_000;
    return resetShifted ? 0 : (Number(curAcc[cKey]) || 0);
  };
  const resolveCal = (cKey, rKey, pKey, cutKey = null) => {
    if (patch?.[cKey] !== undefined) return sanitizeCal(patch[cKey]);
    const resetShifted = patch?.[rKey] !== undefined && Math.abs((Number(patch[rKey]) || 0) - curAcc[rKey]) > 120_000;
    const cutShifted = Boolean(cutKey && patch?.[cutKey] !== undefined && Math.abs((Number(patch[cutKey]) || 0) - (Number(curAcc[cutKey]) || 0)) > 120_000);
    return (preset?.[pKey] || resetShifted || cutShifted) ? null : curAcc[cKey];
  };
  nextAccounts[activeId] = {
    ...curAcc,
    plan: nextPlan,
    planConfigured:
      typeof patch?.planConfigured === 'boolean'
        ? patch.planConfigured
        : VALID_PLANS.has(patch?.plan)
          ? true
          : curAcc.planConfigured,
    rolling5hTarget: resolveTarget('rolling5hTarget', 'target5h'),
    cycleResetAtMs: resolveReset('cycleResetAtMs'),
    weeklyTarget: resolveTarget('weeklyTarget', 'target7d'),
    weeklyResetAtMs: resolveReset('weeklyResetAtMs'),
    weeklyCutoffMs: resolveCutoff('weeklyCutoffMs', 'weeklyResetAtMs'),
    cal5h: resolveCal('cal5h', 'cycleResetAtMs', 'target5h'),
    cal7d: resolveCal('cal7d', 'weeklyResetAtMs', 'target7d', 'weeklyCutoffMs'),
    cgpt5hTarget: resolveTarget('cgpt5hTarget', 'cgpt5h'),
    cgptCycleResetAtMs: resolveReset('cgptCycleResetAtMs'),
    cgptWeeklyTarget: resolveTarget('cgptWeeklyTarget', 'cgpt7d'),
    cgptWeeklyResetAtMs: resolveReset('cgptWeeklyResetAtMs'),
    cgptWeeklyCutoffMs: resolveCutoff('cgptWeeklyCutoffMs', 'cgptWeeklyResetAtMs'),
    cgptCal5h: resolveCal('cgptCal5h', 'cgptCycleResetAtMs', 'cgpt5h'),
    cgptCal7d: resolveCal('cgptCal7d', 'cgptWeeklyResetAtMs', 'cgpt7d', 'cgptWeeklyCutoffMs'),
  };
  const next = mirrorActiveAccount({
    lang: patch?.lang === 'en' ? 'en' : patch?.lang === 'vi' ? 'vi' : cur.lang,
    agentLang: VALID_AGENT_LANGS.has(patch?.agentLang) ? patch.agentLang : cur.agentLang,
    theme: VALID_THEMES.has(patch?.theme) ? patch.theme : cur.theme,
    warnPct: patch?.warnPct !== undefined ? clampPct(patch.warnPct, cur.warnPct) : cur.warnPct,
    critPct: patch?.critPct !== undefined ? clampPct(patch.critPct, cur.critPct) : cur.critPct,
    bgImage:
      typeof patch?.bgImage === 'string'
        ? patch.bgImage.trim().slice(0, 500)
        : cur.bgImage,
    modelLimits: { ...cur.modelLimits },
    activeAccountId: activeId,
    accounts: nextAccounts,
  });
  if (patch?.resetModel && typeof patch.resetModel === 'string') {
    delete next.modelLimits[patch.resetModel];
  }
  if (patch?.modelLimits && typeof patch.modelLimits === 'object') {
    for (const [k, v] of Object.entries(patch.modelLimits)) {
      const n = Number(v);
      if (k && Number.isFinite(n) && n >= 1000 && n <= 100_000_000) {
        next.modelLimits[k] = Math.round(n);
      }
    }
  }
  return writePrefsFile(next);
}

function closeOpenSpansAt(accounts, targetIds, cutMs) {
  for (const id of targetIds) {
    const acc = accounts[id];
    if (!acc) continue;
    const nextSpans = [];
    for (const [s, e] of acc.spans || []) {
      if (e !== null) {
        nextSpans.push([s, e]);
      } else if (cutMs > s) {
        nextSpans.push([s, cutMs]);
      }
    }
    acc.spans = nextSpans;
  }
}

function openAccountSpanAt(acc, startMs) {
  const cleaned = [];
  for (const [s, e] of acc.spans || []) {
    if (e === null) continue;
    if (e <= startMs) {
      cleaned.push([s, e]);
    } else if (s < startMs) {
      cleaned.push([s, startMs]);
    }
  }
  if (cleaned.length && cleaned[cleaned.length - 1][1] === startMs) {
    cleaned[cleaned.length - 1][1] = null;
  } else {
    cleaned.push([startMs, null]);
  }
  acc.spans = cleaned;
}

function handleAccountAction(req) {
  const action = String(req?.action || '');
  const cur = loadPrefs();
  const nextAccounts = {};
  for (const [id, acc] of Object.entries(cur.accounts || {})) {
    nextAccounts[id] = { ...acc, spans: acc.spans.map((sp) => [...sp]) };
  }
  const now = Date.now();
  const clampCutMs = (rawMs) => {
    const n = Number(rawMs);
    if (!Number.isFinite(n) || n <= 0) return now;
    return Math.min(now, Math.max(now - 30 * 86400_000, Math.round(n)));
  };

  if (action === 'switch') {
    const targetId = String(req?.id || '');
    if (!nextAccounts[targetId]) return { ok: false, prefs: cur };
    if (targetId === cur.activeAccountId && req?.cutFromMs === undefined) {
      return { ok: true, prefs: cur };
    }
    const cutMs = clampCutMs(req?.cutFromMs);
    const others = Object.keys(nextAccounts).filter((id) => id !== targetId);
    closeOpenSpansAt(nextAccounts, others, cutMs);
    openAccountSpanAt(nextAccounts[targetId], cutMs);
    const next = mirrorActiveAccount({ ...cur, activeAccountId: targetId, accounts: nextAccounts });
    return { ok: true, prefs: writePrefsFile(next) };
  }

  if (action === 'create') {
    const count = Object.keys(nextAccounts).length;
    if (count >= 12) return { ok: false, error: 'max_accounts', prefs: cur };
    const nameRaw = typeof req?.name === 'string' ? req.name.trim().slice(0, 32) : '';
    const name = nameRaw || `Nick ${count + 1}`;
    let newId = `acc_${count + 1}`;
    while (nextAccounts[newId]) newId = `acc_${Math.random().toString(36).slice(2, 7)}`;
    const plan = VALID_PLANS.has(req?.plan) ? req.plan : cur.plan;
    const pPreset = PLAN_PRESETS[plan] || PLAN_PRESETS.pro;
    const cutMs = clampCutMs(req?.cutFromMs);
    closeOpenSpansAt(nextAccounts, Object.keys(nextAccounts), cutMs);
    nextAccounts[newId] = sanitizeAccountProfile(newId, {
      name,
      plan,
      planConfigured: true,
      rolling5hTarget: pPreset.target5h,
      weeklyTarget: pPreset.target7d,
      cgpt5hTarget: pPreset.cgpt5h,
      cgptWeeklyTarget: pPreset.cgpt7d,
      spans: [[cutMs, null]],
    });
    const next = mirrorActiveAccount({ ...cur, activeAccountId: newId, accounts: nextAccounts });
    return { ok: true, id: newId, prefs: writePrefsFile(next) };
  }

  if (action === 'rename') {
    const id = String(req?.id || cur.activeAccountId);
    const nameRaw = typeof req?.name === 'string' ? req.name.trim().slice(0, 32) : '';
    if (!nextAccounts[id] || !nameRaw) return { ok: false, prefs: cur };
    nextAccounts[id].name = nameRaw;
    const next = mirrorActiveAccount({ ...cur, accounts: nextAccounts });
    return { ok: true, prefs: writePrefsFile(next) };
  }

  if (action === 'setStart') {
    const id = String(req?.id || cur.activeAccountId);
    const acc = nextAccounts[id];
    const startMs = clampCutMs(req?.startMs);
    if (!acc) return { ok: false, prefs: cur };
    const prevSpanOwner = Object.keys(nextAccounts).filter((k) => k !== id);
    closeOpenSpansAt(nextAccounts, prevSpanOwner, startMs);
    const past = (acc.spans || []).filter(([, e]) => e !== null && e < startMs);
    acc.spans = [...past, [startMs, null]];
    const next = mirrorActiveAccount({ ...cur, activeAccountId: id, accounts: nextAccounts });
    return { ok: true, prefs: writePrefsFile(next) };
  }

  if (action === 'delete') {
    const id = String(req?.id || '');
    const keys = Object.keys(nextAccounts);
    if (!nextAccounts[id] || keys.length <= 1) return { ok: false, prefs: cur };
    delete nextAccounts[id];
    let nextActive = cur.activeAccountId;
    if (nextActive === id) {
      nextActive = Object.keys(nextAccounts)[0];
      openAccountSpanAt(nextAccounts[nextActive], now);
    }
    const next = mirrorActiveAccount({ ...cur, activeAccountId: nextActive, accounts: nextAccounts });
    return { ok: true, prefs: writePrefsFile(next) };
  }

  return { ok: false, prefs: cur };
}

function clampPct(val, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(10, Math.min(99, Math.round(n)));
}

function defaultLimitForModel(model) {
  const m = String(model || '').toLowerCase();
  if (!m) return 512_000;
  if (m.includes('gemini-4') || m.includes('hydrogen') || m.includes('carbon') || m.includes('neon') || m.includes('argon')) {
    return 512_000;
  }
  if (m.includes('gemini')) return 1_000_000;
  if (m.includes('claude-sonnet-5') || m.includes('claude-opus-5') || m.includes('claude-5')) return 512_000;
  if (m.includes('claude')) return m.includes('1m') ? 1_000_000 : 200_000;
  if (m.includes('gpt-5')) return 400_000;
  if (m.includes('o3') || m.includes('o4')) return 200_000;
  if (m.includes('gpt-4') || m.includes('o1')) return 128_000;
  return 512_000;
}

function formatModelLabel(model) {
  if (!model) return 'Unknown Model';
  return String(model)
    .split('-')
    .map((part) => (part.length ? part[0].toUpperCase() + part.slice(1) : part))
    .join(' ');
}

function cleanUserPromptPreview(text) {
  if (!text) return '';
  let s = String(text);
  const m = /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i.exec(s);
  if (m) s = m[1];
  return s.replace(/\s+/g, ' ').trim().slice(0, 120);
}

// Transcript parse cache keyed by path -> { key, parsed }
const parseCache = new Map();

function parseTranscript(path) {
  const st = statOf(path);
  if (st.size < 0) {
    parseCache.delete(path);
    return null;
  }
  const key = `${st.mtime}:${st.size}:${st.ino}`;
  const hit = parseCache.get(path);
  if (hit && hit.key === key) {
    return { ...hit.parsed, fileKey: key };
  }

  let raw = '';
  try {
    raw = readFileSync(path, 'utf-8');
  } catch {
    return null;
  }

  const lines = raw.split('\n');
  const steps = [];
  const outline = [];
  let currentTurn = null;
  let lastEntry = null;
  let userTurns = 0;
  let toolResultCount = 0;
  let totalSteps = 0;
  let totalUncachedInput = 0;
  let totalCacheRead = 0;
  let totalOutput = 0;
  let lastUserPrompt = '';
  let latestModel = '';
  let prevPromptTokens = null;
  let compactionCount = 0;
  let lastError = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let entry;
    try {
      entry = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    totalSteps += 1;
    lastEntry = entry;

    if (entry.type === 'USER_INPUT') {
      userTurns += 1;
      const preview = cleanUserPromptPreview(entry.content);
      if (preview) lastUserPrompt = preview;
      currentTurn = {
        turnIndex: userTurns,
        stepIndex: Number(entry.step_index) || 0,
        createdAt: entry.created_at || '',
        prompt: preview || `Turn #${userTurns}`,
        startTokens: prevPromptTokens ?? 0,
        endTokens: prevPromptTokens ?? 0,
        modelSteps: 0,
        outputTokens: 0,
        tools: [],
      };
      outline.push(currentTurn);
      continue;
    }

    if (entry.type === 'GENERIC') {
      toolResultCount += 1;
      continue;
    }

    if (entry.type === 'ERROR_MESSAGE') {
      lastError = String(entry.content || 'Model error').slice(0, 160);
      continue;
    }

    if (entry.type === 'PLANNER_RESPONSE') {
      if (entry.model) latestModel = String(entry.model);
      const hasTokens =
        entry.input_tokens !== undefined ||
        entry.cache_read_tokens !== undefined ||
        entry.output_tokens !== undefined;
      if (!hasTokens) continue;

      const inputTokens = Number(entry.input_tokens) || 0;
      const cacheReadTokens = Number(entry.cache_read_tokens) || 0;
      const outputTokens = Number(entry.output_tokens) || 0;
      const totalPromptTokens = inputTokens + cacheReadTokens;
      const delta = prevPromptTokens === null ? totalPromptTokens : totalPromptTokens - prevPromptTokens;
      const isCompaction = prevPromptTokens !== null && delta < -1500;
      if (isCompaction) compactionCount += 1;
      prevPromptTokens = totalPromptTokens;

      totalUncachedInput += inputTokens;
      totalCacheRead += cacheReadTokens;
      totalOutput += outputTokens;

      const tools = Array.isArray(entry.tool_calls)
        ? entry.tool_calls.map((tc) => String(tc?.name || '').trim()).filter(Boolean)
        : [];
      const cacheHitPct =
        totalPromptTokens > 0 ? Math.round((cacheReadTokens / totalPromptTokens) * 1000) / 10 : 0;

      if (currentTurn) {
        if (currentTurn.modelSteps === 0 && currentTurn.startTokens === 0) {
          currentTurn.startTokens = totalPromptTokens;
        }
        currentTurn.endTokens = totalPromptTokens;
        currentTurn.modelSteps += 1;
        currentTurn.outputTokens += outputTokens;
        for (const tn of tools) {
          if (!currentTurn.tools.includes(tn)) currentTurn.tools.push(tn);
        }
      }

      steps.push({
        stepIndex: Number(entry.step_index) || 0,
        createdAt: entry.created_at || '',
        model: entry.model || latestModel || '',
        status: entry.status || 'DONE',
        inputTokens,
        cacheReadTokens,
        outputTokens,
        totalPromptTokens,
        delta,
        isCompaction,
        cacheHitPct,
        tools,
        hasThinking: Boolean(entry.thinking),
      });
    }
  }

  const isActive = Boolean(
    lastEntry && (
      lastEntry.type === 'USER_INPUT' ||
      lastEntry.type === 'GENERIC' ||
      (lastEntry.type === 'PLANNER_RESPONSE' && (lastEntry.status !== 'DONE' || (Array.isArray(lastEntry.tool_calls) && lastEntry.tool_calls.length > 0)))
    )
  );

  const parsed = {
    totalSteps,
    userTurns,
    toolResultCount,
    modelSteps: steps.length,
    latestModel,
    lastUserPrompt,
    lastError,
    compactionCount,
    isActive,
    totals: {
      uncachedInput: totalUncachedInput,
      cacheRead: totalCacheRead,
      output: totalOutput,
      allInput: totalUncachedInput + totalCacheRead,
    },
    outline,
    steps,
  };

  parseCache.delete(path);
  parseCache.set(path, { key, parsed });
  if (parseCache.size > 64) {
    parseCache.delete(parseCache.keys().next().value);
  }
  return { ...parsed, fileKey: key };
}

function getUiStamp() {
  const h = statOf(join(__dirname, 'index.html')).mtime;
  const c = statOf(join(__dirname, 'styles.css')).mtime;
  const j = statOf(join(__dirname, 'app.js')).mtime;
  return `${Math.round(h)}:${Math.round(c)}:${Math.round(j)}`;
}

function computeChatMetrics(parsed, prefs) {
  const latest = parsed.steps.length ? parsed.steps[parsed.steps.length - 1] : null;
  const modelId = latest?.model || parsed.latestModel || '';
  const defaultLimit = defaultLimitForModel(modelId);
  const customLimit = Number(prefs.modelLimits?.[modelId]);
  const contextLimit = Number.isFinite(customLimit) && customLimit > 0 ? customLimit : defaultLimit;

  const usedTokens = latest ? latest.totalPromptTokens : 0;
  const cachedTokens = latest ? latest.cacheReadTokens : 0;
  const freshTokens = latest ? latest.inputTokens : 0;
  const lastOutputTokens = latest ? latest.outputTokens : 0;
  const usagePct = contextLimit > 0 ? Math.round((usedTokens / contextLimit) * 1000) / 10 : 0;
  const remainingTokens = Math.max(0, contextLimit - usedTokens);
  const cacheHitPct = usedTokens > 0 ? Math.round((cachedTokens / usedTokens) * 1000) / 10 : 0;

  return {
    model: {
      id: modelId,
      label: formatModelLabel(modelId),
      defaultLimit,
      limit: contextLimit,
      isCustomLimit: Boolean(customLimit && customLimit !== defaultLimit),
    },
    current: {
      usedTokens,
      cachedTokens,
      freshTokens,
      lastOutputTokens,
      remainingTokens,
      usagePct,
      cacheHitPct,
      stepIndex: latest?.stepIndex ?? 0,
      updatedAt: latest?.createdAt || '',
    },
  };
}

function effectiveCycleCutoff(spec, prefs, storedResetAt) {
  const raw = storedResetAt - spec.windowMs;
  const ov = spec.cutoffKey ? (Number(prefs?.[spec.cutoffKey]) || 0) : 0;
  return ov > raw && ov <= storedResetAt ? ov : raw;
}

function resolveReadOnlyCutoff(spec, prefs, now) {
  const storedReset = Number(prefs?.[spec.resetKey]) || 0;
  const spans = activeAccountSpans(prefs);
  if (storedReset > now) return effectiveCycleCutoff(spec, prefs, storedReset);
  if (storedReset > 0) {
    const times = collectStepTimestampsSince(storedReset, now, spec.family, spans);
    let cursor = storedReset;
    let awaiting = true;
    let newEnd = 0;
    for (const t of times) {
      if (t < cursor) continue;
      if (t + spec.windowMs > now) {
        newEnd = t + spec.windowMs;
        awaiting = false;
        break;
      }
      cursor = t + spec.windowMs;
    }
    return awaiting ? cursor : newEnd - spec.windowMs;
  }
  return now - spec.windowMs;
}

function summarizeChatQuota(parsed, modelId, prefs, now = Date.now()) {
  const fam = modelFamilyOf(modelId);
  const spec5 = poolSpec('5h', fam);
  const spec7 = poolSpec('7d', fam);
  const accId = prefs?.activeAccountId || 'main';
  const spans = activeAccountSpans(prefs);
  const cached5 = windowCache.get(`5h:${fam}:${accId}`)?.payload;
  const cached7 = windowCache.get(`7d:${fam}:${accId}`)?.payload;
  const cutoff5h = cached5 && (!cached5.isSyncedCycle || cached5.windowEndMs > now)
    ? cached5.cutoffMs
    : resolveReadOnlyCutoff(spec5, prefs, now);
  const cutoff7d = cached7 && (!cached7.isSyncedCycle || cached7.windowEndMs > now)
    ? cached7.cutoffMs
    : resolveReadOnlyCutoff(spec7, prefs, now);

  let eff5h = 0;
  let req5h = 0;
  let eff7d = 0;
  let req7d = 0;
  let effAll = 0;
  const maxMs = now + 60_000;
  for (const s of parsed.steps || []) {
    if (modelFamilyOf(s.model) !== fam) continue;
    const eff = s.inputTokens + s.outputTokens;
    const ms = Date.parse(s.createdAt);
    if (Number.isFinite(ms) && !stepOwnedBySpans(ms, spans)) continue;
    effAll += eff;
    if (!Number.isFinite(ms) || ms > maxMs) continue;
    if (ms >= cutoff5h) {
      eff5h += eff;
      req5h += 1;
    }
    if (ms >= cutoff7d) {
      eff7d += eff;
      req7d += 1;
    }
  }

  const has5h = PLAN_PRESETS[prefs?.plan]?.has5h !== false;
  const hasClaudeGpt = PLAN_PRESETS[prefs?.plan]?.hasClaudeGpt !== false;
  const target5h = Number(prefs?.[spec5.targetKey]) || spec5.defaultTarget;
  const target7d = Number(prefs?.[spec7.targetKey]) || spec7.defaultTarget;
  const pct5h = target5h > 0 ? Math.round((eff5h / target5h) * 1000) / 10 : 0;
  const pct7d = target7d > 0 ? Math.round((eff7d / target7d) * 1000) / 10 : 0;
  const pctAllOn5h = target5h > 0 ? Math.round((effAll / target5h) * 1000) / 10 : 0;
  return {
    family: fam,
    has5h,
    hasClaudeGpt,
    eff5h,
    req5h,
    target5h,
    pct5h,
    eff7d,
    req7d,
    target7d,
    pct7d,
    effAll,
    pctAllOn5h,
  };
}

function buildCompactChatSummary(requestedConv, prefs) {
  const conv = resolveConversationId(requestedConv, '');
  if (!conv || !ID_RE.test(conv)) return { found: false, conversationId: null };
  const transcriptPath = findTranscriptPath(conv);
  if (!transcriptPath) return { found: false, conversationId: conv };
  const parsed = parseTranscript(transcriptPath);
  if (!parsed || !parsed.steps.length) return { found: false, conversationId: conv };
  const { model, current } = computeChatMetrics(parsed, prefs);
  const quota = summarizeChatQuota(parsed, model.id, prefs);
  return {
    found: true,
    conversationId: conv,
    model,
    current,
    quota,
    summary: {
      isActive: parsed.isActive,
      compactionCount: parsed.compactionCount,
      modelSteps: parsed.modelSteps,
    },
  };
}

function buildContextPayload(conv, clientEtag) {
  const prefs = loadPrefs();
  const uiStamp = getUiStamp();
  if (!conv || !ID_RE.test(conv)) {
    return {
      conversationId: conv || null,
      found: false,
      prefs,
      uiStamp,
      bootId: BOOT_ID,
      etag: `empty:${prefsVersion}:${uiStamp}:${BOOT_ID}`,
    };
  }
  const transcriptPath = findTranscriptPath(conv);
  if (!transcriptPath) {
    const etag = `missing:${conv}:${prefsVersion}:${uiStamp}:${BOOT_ID}`;
    if (clientEtag && clientEtag === etag) {
      return { conversationId: conv, unchanged: true, etag, uiStamp, bootId: BOOT_ID };
    }
    return {
      conversationId: conv,
      found: false,
      prefs,
      uiStamp,
      bootId: BOOT_ID,
      etag,
    };
  }

  const parsed = parseTranscript(transcriptPath);
  if (!parsed) {
    return {
      conversationId: conv,
      found: false,
      prefs,
      uiStamp,
      bootId: BOOT_ID,
      etag: `unreadable:${conv}:${prefsVersion}:${uiStamp}:${BOOT_ID}`,
    };
  }

  const etag = `${conv}:${parsed.fileKey}:${prefsVersion}:${uiStamp}:${BOOT_ID}`;
  if (clientEtag && clientEtag === etag) {
    return { conversationId: conv, unchanged: true, etag, uiStamp, bootId: BOOT_ID };
  }

  const { model, current } = computeChatMetrics(parsed, prefs);
  const quota = summarizeChatQuota(parsed, model.id, prefs);
  const sessionCachePct =
    parsed.totals.allInput > 0
      ? Math.round((parsed.totals.cacheRead / parsed.totals.allInput) * 1000) / 10
      : 0;

  return {
    conversationId: conv,
    found: true,
    etag,
    uiStamp,
    bootId: BOOT_ID,
    model,
    current,
    quota,
    summary: {
      totalSteps: parsed.totalSteps,
      modelSteps: parsed.modelSteps,
      userTurns: parsed.userTurns,
      toolResultCount: parsed.toolResultCount,
      compactionCount: parsed.compactionCount,
      isActive: parsed.isActive,
      sessionCachePct,
      totals: parsed.totals,
      lastUserPrompt: parsed.lastUserPrompt,
      lastError: parsed.lastError,
    },
    outline: parsed.outline.slice(-60),
    steps: parsed.steps.slice(-120),
    prefs,
  };
}

function computeBrainSignature() {
  let count = 0;
  let sum = 0;
  const seen = new Set();
  for (const appData of findAppDataDirs()) {
    const brain = join(appData, 'brain');
    for (const id of safeReaddir(brain)) {
      if (!ID_RE.test(id) || seen.has(id)) continue;
      seen.add(id);
      const st = statOf(join(brain, id, '.system_generated', 'logs', 'transcript.jsonl'));
      if (st.size > 0) {
        count += 1;
        sum += st.mtime + st.size;
      }
    }
  }
  return `${count}:${Math.round(sum)}`;
}

let recentCache = { at: 0, list: [] };
function listRecentConversations() {
  const now = Date.now();
  if (now - recentCache.at < 1000) return recentCache.list;
  const found = [];
  for (const appData of findAppDataDirs()) {
    const brain = join(appData, 'brain');
    for (const id of safeReaddir(brain)) {
      if (!ID_RE.test(id)) continue;
      const tp = join(brain, id, '.system_generated', 'logs', 'transcript.jsonl');
      const st = statOf(tp);
      if (st.size > 0) {
        found.push({ id, mtime: st.mtime, size: st.size });
      }
    }
  }
  found.sort((a, b) => b.mtime - a.mtime);
  recentCache = { at: now, list: found.slice(0, 12) };
  return recentCache.list;
}

const WINDOW_SPECS = {
  '5h': {
    windowMs: 5 * 60 * 60 * 1000,
    bucketCount: 20, // 20 x 15m
    cacheTtlMs: 4000,
    resetKey: 'cycleResetAtMs',
    targetKey: 'rolling5hTarget',
    defaultTarget: 10_000_000,
  },
  '7d': {
    windowMs: 7 * 24 * 60 * 60 * 1000,
    bucketCount: 7, // 7 x 1d
    cacheTtlMs: 8000,
    resetKey: 'weeklyResetAtMs',
    targetKey: 'weeklyTarget',
    defaultTarget: 40_000_000,
  },
};
const windowCache = new Map();

function normFamily(family) {
  return family === 'claude_gpt' ? 'claude_gpt' : 'gemini';
}

function poolSpec(kind, family = 'gemini') {
  const normKind = kind === '7d' ? '7d' : '5h';
  const fam = normFamily(family);
  const base = WINDOW_SPECS[normKind];
  if (fam === 'claude_gpt') {
    return {
      ...base,
      kind: normKind,
      family: 'claude_gpt',
      resetKey: normKind === '7d' ? 'cgptWeeklyResetAtMs' : 'cgptCycleResetAtMs',
      cutoffKey: normKind === '7d' ? 'cgptWeeklyCutoffMs' : null,
      targetKey: normKind === '7d' ? 'cgptWeeklyTarget' : 'cgpt5hTarget',
      calKey: normKind === '7d' ? 'cgptCal7d' : 'cgptCal5h',
      presetKey: normKind === '7d' ? 'cgpt7d' : 'cgpt5h',
      defaultTarget: normKind === '7d' ? PLAN_PRESETS.pro.cgpt7d : PLAN_PRESETS.pro.cgpt5h,
    };
  }
  return {
    ...base,
    kind: normKind,
    family: 'gemini',
    cutoffKey: normKind === '7d' ? 'weeklyCutoffMs' : null,
    calKey: normKind === '7d' ? 'cal7d' : 'cal5h',
    presetKey: normKind === '7d' ? 'target7d' : 'target5h',
  };
}

function modelFamilyOf(model) {
  const m = String(model || '').toLowerCase();
  if (
    m.includes('claude') ||
    m.includes('sonnet') ||
    m.includes('opus') ||
    m.includes('haiku') ||
    m.includes('anthropic') ||
    m.includes('gpt') ||
    m.includes('openai') ||
    m.includes('codex') ||
    /\bo[134](?:-|$)/.test(m)
  ) {
    return 'claude_gpt';
  }
  return 'gemini';
}

function collectStepTimestampsSince(sinceMs, now, family = 'gemini', spans = null) {
  const times = [];
  const seen = new Set();
  for (const appData of findAppDataDirs()) {
    const brain = join(appData, 'brain');
    for (const id of safeReaddir(brain)) {
      if (!ID_RE.test(id) || seen.has(id)) continue;
      const tp = join(brain, id, '.system_generated', 'logs', 'transcript.jsonl');
      const st = statOf(tp);
      if (st.size <= 0 || st.mtime < sinceMs) continue;
      seen.add(id);
      const parsed = parseTranscript(tp);
      if (!parsed?.steps?.length) continue;
      for (const s of parsed.steps) {
        if (family && modelFamilyOf(s.model) !== family) continue;
        const ms = Date.parse(s.createdAt);
        if (Number.isFinite(ms) && ms >= sinceMs && ms <= now + 60_000 && stepOwnedBySpans(ms, spans)) {
          times.push(ms);
        }
      }
    }
  }
  times.sort((a, b) => a - b);
  return times;
}

function summarizeWindowRange(cutoffMs, windowEndMs, now, family = 'gemini', spans = null) {
  const targetFam = normFamily(family);
  let requests = 0;
  let uncachedInput = 0;
  let cacheRead = 0;
  let output = 0;
  const convIds = new Set();
  const modelMap = new Map();
  const maxMs = Math.min(windowEndMs, now + 60_000);
  const seenConv = new Set();

  for (const appData of findAppDataDirs()) {
    const brain = join(appData, 'brain');
    for (const id of safeReaddir(brain)) {
      if (!ID_RE.test(id) || seenConv.has(id)) continue;
      const tp = join(brain, id, '.system_generated', 'logs', 'transcript.jsonl');
      const st = statOf(tp);
      if (st.size <= 0 || st.mtime < cutoffMs) continue;
      seenConv.add(id);
      const parsed = parseTranscript(tp);
      if (!parsed?.steps?.length) continue;

      for (const s of parsed.steps) {
        if (modelFamilyOf(s.model) !== targetFam) continue;
        const ms = Date.parse(s.createdAt);
        if (!Number.isFinite(ms) || ms < cutoffMs || ms > maxMs || !stepOwnedBySpans(ms, spans)) continue;
        requests += 1;
        uncachedInput += s.inputTokens;
        cacheRead += s.cacheReadTokens;
        output += s.outputTokens;
        convIds.add(id);

        const mKey = s.model || 'unknown';
        let mAcc = modelMap.get(mKey);
        if (!mAcc) {
          mAcc = { id: mKey, label: formatModelLabel(mKey), requests: 0, effectiveTokens: 0 };
          modelMap.set(mKey, mAcc);
        }
        mAcc.requests += 1;
        mAcc.effectiveTokens += s.inputTokens + s.outputTokens;
      }
    }
  }

  const effectiveTokens = uncachedInput + output;
  const allPromptTokens = uncachedInput + cacheRead;
  const cacheHitPct = allPromptTokens > 0 ? Math.round((cacheRead / allPromptTokens) * 1000) / 10 : 0;
  const models = [...modelMap.values()]
    .sort((a, b) => b.effectiveTokens - a.effectiveTokens)
    .slice(0, 3)
    .map((m) => ({
      ...m,
      sharePct: effectiveTokens > 0 ? Math.round((m.effectiveTokens / effectiveTokens) * 100) : 0,
    }));

  return {
    conversations: convIds.size,
    requests,
    uncachedInput,
    cacheRead,
    output,
    effectiveTokens,
    cacheHitPct,
    topModel: models[0]?.label || '',
    models,
  };
}

function recordCycleHistory(kind, cutoffMs, endMs, prefs, reason = 'auto_reset', now = Date.now(), family = 'gemini', spans = null) {
  const spec = poolSpec(kind, family);
  const normKind = spec.kind;
  const normFam = spec.family;
  const accId = prefs?.activeAccountId || 'main';
  const accProfile = activeAccountProfile(prefs);
  const ownSpans = spans ?? accProfile?.spans ?? null;
  const g = summarizeWindowRange(cutoffMs, endMs, now, normFam, ownSpans);
  if (g.requests === 0 && reason !== 'manual_snapshot') {
    return null;
  }

  const existing = loadHistory();
  if (
    reason !== 'manual_snapshot' &&
    existing.some((h) => h.kind === normKind && (h.family || 'gemini') === normFam && (h.accountId || 'main') === accId && h.reason !== 'manual_snapshot' && Math.abs((h.endMs || 0) - endMs) < 60_000)
  ) {
    return null;
  }

  const calKey = spec.calKey;
  const targetKey = spec.targetKey;
  const targetTokens = Number(prefs?.[targetKey]) || spec.defaultTarget;
  const cal = prefs?.[calKey];
  const calValid = Boolean(
    cal &&
    g.effectiveTokens >= cal.tokens &&
    (cal.resetAtMs === 0 || Math.abs(cal.resetAtMs - endMs) < 120_000),
  );
  const rawPct = calValid
    ? (100 - cal.leftPct) + (targetTokens > 0 ? ((g.effectiveTokens - cal.tokens) / targetTokens) * 100 : 0)
    : (targetTokens > 0 ? (g.effectiveTokens / targetTokens) * 100 : 0);
  const usedPct = Math.round(Math.min(999, Math.max(0, rawPct)) * 10) / 10;
  const tokensPerPct = calValid && usedPct >= 2 ? Math.round(g.effectiveTokens / usedPct) : null;
  const impliedLimit = calValid && usedPct >= 2 ? Math.round(g.effectiveTokens / (usedPct / 100)) : null;

  const entry = {
    id: `${normKind}-${normFam}-${Math.round(now)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: normKind,
    family: normFam,
    accountId: accId,
    accountName: accProfile?.name || 'Nick chính',
    plan: prefs?.plan || 'pro',
    reason,
    savedAt: now,
    cutoffMs: Math.round(cutoffMs),
    endMs: Math.round(endMs),
    effectiveTokens: g.effectiveTokens,
    uncachedInput: g.uncachedInput,
    output: g.output,
    cacheRead: g.cacheRead,
    cacheHitPct: g.cacheHitPct,
    requests: g.requests,
    conversations: g.conversations,
    targetTokens,
    usedPct,
    calLeftPct: calValid ? cal.leftPct : null,
    calTokens: calValid ? cal.tokens : null,
    tokensPerPct,
    impliedLimit,
    topModel: g.topModel,
    models: g.models,
  };

  saveHistory([entry, ...existing]);
  return entry;
}

function resolveWindowBounds(kind, spec, prefs, now) {
  const storedResetAt = Number(prefs[spec.resetKey]) || 0;
  if (storedResetAt <= 0) {
    return {
      cutoff: now - spec.windowMs,
      windowEnd: now,
      isSyncedCycle: false,
      awaitingFirstTurn: false,
      prefs,
    };
  }
  if (storedResetAt > now) {
    return {
      cutoff: effectiveCycleCutoff(spec, prefs, storedResetAt),
      windowEnd: storedResetAt,
      isSyncedCycle: true,
      awaitingFirstTurn: false,
      prefs,
    };
  }

  // Previous cycle expired (now >= storedResetAt).
  // Archive the completed cycle into quota-history.json before rolling.
  const spans = activeAccountSpans(prefs);
  recordCycleHistory(kind, effectiveCycleCutoff(spec, prefs, storedResetAt), storedResetAt, prefs, 'auto_reset', now, spec.family, spans);

  // Antigravity starts the next fixed cycle on the FIRST request after reset (owned by this account).
  const times = collectStepTimestampsSince(storedResetAt, now, spec.family, spans);
  let cursor = storedResetAt;
  let newEnd = 0;
  let awaiting = true;

  for (const t of times) {
    if (t < cursor) continue;
    if (t + spec.windowMs > now) {
      newEnd = t + spec.windowMs;
      awaiting = false;
      break;
    }
    cursor = t + spec.windowMs;
  }

  const calKey = spec.calKey;
  const nextResetVal = awaiting ? cursor : newEnd;
  let updatedPrefs = prefs;
  const hasCutoffOv = Boolean(spec.cutoffKey && Number(prefs[spec.cutoffKey]) > 0);
  if (nextResetVal !== storedResetAt || prefs[calKey] || hasCutoffOv) {
    const patch = { [spec.resetKey]: nextResetVal, [calKey]: null };
    if (spec.cutoffKey && hasCutoffOv) patch[spec.cutoffKey] = 0;
    updatedPrefs = savePrefs(patch);
  }

  return {
    cutoff: awaiting ? cursor : newEnd - spec.windowMs,
    windowEnd: nextResetVal,
    isSyncedCycle: true,
    awaitingFirstTurn: awaiting,
    prefs: updatedPrefs,
  };
}

function buildWindowPayload(kind, activeConv, family = 'gemini') {
  const spec = poolSpec(kind, family);
  const normKind = spec.kind;
  const normFam = spec.family;
  const now = Date.now();
  let prefs = loadPrefs();
  const accId = prefs.activeAccountId || 'main';
  const spans = activeAccountSpans(prefs);
  const cacheKey = `${normKind}:${normFam}:${accId}`;
  const brainSig = computeBrainSignature();
  const cached = windowCache.get(cacheKey);
  if (
    cached &&
    cached.brainSig === brainSig &&
    cached.prefsVer === prefsVersion &&
    cached.historyVer === historyVersion &&
    (!cached.payload.isSyncedCycle || cached.payload.windowEndMs > now) &&
    now - cached.at < 15_000
  ) {
    const activeChat = buildCompactChatSummary(activeConv, prefs);
    const liveResetInMs = cached.payload.isSyncedCycle
      ? Math.max(0, cached.payload.windowEndMs - now)
      : (cached.payload.oldestStepMs ? Math.max(0, cached.payload.oldestStepMs + spec.windowMs - now) : 0);
    return {
      ...cached.payload,
      generatedAt: now,
      resetInMs: liveResetInMs,
      activeConversationId: activeChat.conversationId || activeConv || null,
      activeChat,
    };
  }

  const bounds = resolveWindowBounds(normKind, spec, prefs, now);
  prefs = bounds.prefs;
  const { cutoff, windowEnd, isSyncedCycle, awaitingFirstTurn } = bounds;

  const bucketMs = spec.windowMs / spec.bucketCount;
  let oldestStepMs = Infinity;
  let newestStepMs = 0;

  const families = {
    gemini: { requests: 0, conversations: 0, uncachedInput: 0, cacheRead: 0, output: 0 },
    claude_gpt: { requests: 0, conversations: 0, uncachedInput: 0, cacheRead: 0, output: 0 },
  };
  const geminiConvIds = new Set();
  const claudeConvIds = new Set();

  const modelMap = new Map();
  const convList = [];
  const buckets = Array.from({ length: spec.bucketCount }, (_, idx) => ({
    index: idx,
    startMs: cutoff + idx * bucketMs,
    endMs: cutoff + (idx + 1) * bucketMs,
    requests: 0,
    effectiveTokens: 0,
    cacheRead: 0,
  }));

  const seenConv = new Set();
  for (const appData of findAppDataDirs()) {
    const brain = join(appData, 'brain');
    for (const id of safeReaddir(brain)) {
      if (!ID_RE.test(id) || seenConv.has(id)) continue;
      const tp = join(brain, id, '.system_generated', 'logs', 'transcript.jsonl');
      const st = statOf(tp);
      if (st.size <= 0 || st.mtime < cutoff) continue;
      seenConv.add(id);

      const parsed = parseTranscript(tp);
      if (!parsed || !parsed.steps.length) continue;

      let cReq = 0;
      let cIn = 0;
      let cCache = 0;
      let cOut = 0;
      let cLastMs = 0;
      let cLastModel = parsed.latestModel || '';
      let cLatestContext = 0;

      for (const s of parsed.steps) {
        const ms = Date.parse(s.createdAt);
        if (!Number.isFinite(ms) || ms < cutoff || ms > now + 60_000 || !stepOwnedBySpans(ms, spans)) continue;

        const famKey = modelFamilyOf(s.model);
        const fam = families[famKey];
        fam.requests += 1;
        fam.uncachedInput += s.inputTokens;
        fam.cacheRead += s.cacheReadTokens;
        fam.output += s.outputTokens;
        if (famKey === 'gemini') {
          geminiConvIds.add(id);
        } else {
          claudeConvIds.add(id);
        }
        if (famKey !== normFam) continue;

        if (ms < oldestStepMs) oldestStepMs = ms;
        if (ms > newestStepMs) newestStepMs = ms;
        const bIdx = Math.min(spec.bucketCount - 1, Math.max(0, Math.floor((ms - cutoff) / bucketMs)));
        buckets[bIdx].requests += 1;
        buckets[bIdx].effectiveTokens += s.inputTokens + s.outputTokens;
        buckets[bIdx].cacheRead += s.cacheReadTokens;

        cReq += 1;
        cIn += s.inputTokens;
        cCache += s.cacheReadTokens;
        cOut += s.outputTokens;
        if (ms > cLastMs) cLastMs = ms;
        if (s.model) cLastModel = s.model;
        cLatestContext = s.totalPromptTokens;

        const mKey = s.model || 'unknown';
        let mAcc = modelMap.get(mKey);
        if (!mAcc) {
          mAcc = {
            modelId: mKey,
            label: formatModelLabel(mKey),
            family: famKey,
            requests: 0,
            uncachedInput: 0,
            cacheRead: 0,
            output: 0,
          };
          modelMap.set(mKey, mAcc);
        }
        mAcc.requests += 1;
        mAcc.uncachedInput += s.inputTokens;
        mAcc.cacheRead += s.cacheReadTokens;
        mAcc.output += s.outputTokens;
      }

      if (cReq > 0) {
        convList.push({
          id,
          preview: parsed.outline?.[0]?.prompt || parsed.lastUserPrompt || id.slice(0, 8),
          model: formatModelLabel(cLastModel),
          family: normFam,
          requests: cReq,
          uncachedInput: cIn,
          cacheRead: cCache,
          output: cOut,
          effectiveTokens: cIn + cOut,
          latestContext: cLatestContext,
          lastAtMs: cLastMs,
        });
      }
    }
  }

  families.gemini.conversations = geminiConvIds.size;
  families.claude_gpt.conversations = claudeConvIds.size;

  convList.sort((a, b) => b.lastAtMs - a.lastAtMs);
  const byModel = [...modelMap.values()]
    .map((m) => ({ ...m, effectiveTokens: m.uncachedInput + m.output }))
    .sort((a, b) => b.effectiveTokens - a.effectiveTokens);

  // Active pool (Gemini Models OR Claude/GPT) isolated from the other pool.
  const g = families[normFam];
  const effectiveTokens = g.uncachedInput + g.output;
  const allPromptTokens = g.uncachedInput + g.cacheRead;
  const cacheHitPct = allPromptTokens > 0 ? Math.round((g.cacheRead / allPromptTokens) * 1000) / 10 : 0;
  const resetInMs = isSyncedCycle
    ? Math.max(0, windowEnd - now)
    : (Number.isFinite(oldestStepMs) ? Math.max(0, oldestStepMs + spec.windowMs - now) : 0);
  const refTarget = prefs[spec.targetKey] || spec.defaultTarget;
  const calKey = spec.calKey;
  const cal = prefs[calKey];
  const calValid = Boolean(
    cal &&
    effectiveTokens >= cal.tokens &&
    (!isSyncedCycle || cal.resetAtMs === 0 || Math.abs(cal.resetAtMs - windowEnd) < 120_000),
  );
  const rawPct = calValid
    ? (100 - cal.leftPct) + (refTarget > 0 ? ((effectiveTokens - cal.tokens) / refTarget) * 100 : 0)
    : (refTarget > 0 ? (effectiveTokens / refTarget) * 100 : 0);
  const refPct = Math.round(Math.min(999, Math.max(0, rawPct)) * 10) / 10;

  const conversations = convList.slice(0, 30).map((c) => {
    const quotaPct = refTarget > 0 ? Math.round((c.effectiveTokens / refTarget) * 1000) / 10 : 0;
    const sharePct = effectiveTokens > 0 ? Math.round((c.effectiveTokens / effectiveTokens) * 1000) / 10 : 0;
    return { ...c, quotaPct, sharePct };
  });

  const payload = {
    kind: normKind,
    family: normFam,
    windowHours: normKind === '7d' ? 168 : 5,
    generatedAt: now,
    cutoffMs: cutoff,
    windowEndMs: windowEnd,
    isSyncedCycle,
    awaitingFirstTurn,
    uiStamp: getUiStamp(),
    bootId: BOOT_ID,
    activeConversationId: activeConv || null,
    totals: {
      conversations: g.conversations,
      requests: g.requests,
      uncachedInput: g.uncachedInput,
      cacheRead: g.cacheRead,
      output: g.output,
      effectiveTokens,
      allPromptTokens,
      cacheHitPct,
    },
    families: {
      gemini: { ...families.gemini, effectiveTokens: families.gemini.uncachedInput + families.gemini.output },
      claude_gpt: { ...families.claude_gpt, effectiveTokens: families.claude_gpt.uncachedInput + families.claude_gpt.output },
    },
    plan: {
      id: prefs.plan,
      label: PLAN_PRESETS[prefs.plan]?.label || 'Google AI Pro',
      has5h: PLAN_PRESETS[prefs.plan]?.has5h !== false,
      hasClaudeGpt: PLAN_PRESETS[prefs.plan]?.hasClaudeGpt !== false,
      presets: PLAN_PRESETS,
    },
    account: {
      id: accId,
      name: prefs.accounts?.[accId]?.name || 'Nick chính',
      list: Object.values(prefs.accounts || {}).map((a) => ({
        id: a.id,
        name: a.name,
        plan: a.plan,
        activeSinceMs: a.spans?.[a.spans.length - 1]?.[0] ?? 0,
      })),
    },
    reference: {
      targetTokens: refTarget,
      pct: refPct,
      calibrated: calValid ? cal : null,
    },
    resetInMs,
    oldestStepMs: Number.isFinite(oldestStepMs) ? oldestStepMs : null,
    newestStepMs: newestStepMs || null,
    buckets,
    byModel,
    conversations,
    history: loadHistory().slice(0, 60),
    prefs,
  };

  windowCache.set(cacheKey, { at: now, prefsVer: prefsVersion, historyVer: historyVersion, brainSig, payload });
  const activeChat = buildCompactChatSummary(activeConv, prefs);
  return { ...payload, activeConversationId: activeChat.conversationId || activeConv || null, activeChat };
}

function buildRolling5hPayload(activeConv) {
  return buildWindowPayload('5h', activeConv);
}

function miniSlotFromWindow(w) {
  return {
    eff: w.totals?.effectiveTokens || 0,
    target: w.reference?.targetTokens || 0,
    pct: w.reference?.pct || 0,
    resetInMs: w.resetInMs || 0,
    isSyncedCycle: Boolean(w.isSyncedCycle),
    awaitingFirstTurn: Boolean(w.awaitingFirstTurn),
  };
}

function buildMiniPayload(requestedConv) {
  const w5 = buildWindowPayload('5h', requestedConv, 'gemini');
  const w7 = buildWindowPayload('7d', requestedConv, 'gemini');
  const c5 = buildWindowPayload('5h', requestedConv, 'claude_gpt');
  const c7 = buildWindowPayload('7d', requestedConv, 'claude_gpt');
  const hasClaudeGpt = w5.plan?.hasClaudeGpt !== false;
  const rawFam = w5.activeChat?.model?.id ? modelFamilyOf(w5.activeChat.model.id) : 'gemini';
  const activeFamily = hasClaudeGpt ? rawFam : 'gemini';
  return {
    uiStamp: w5.uiStamp,
    bootId: w5.bootId,
    prefs: w5.prefs,
    plan: w5.plan,
    has5h: w5.plan?.has5h !== false,
    hasClaudeGpt,
    account: w5.account,
    activeChat: w5.activeChat,
    activeFamily,
    q5h: miniSlotFromWindow(w5),
    q7d: miniSlotFromWindow(w7),
    c5h: miniSlotFromWindow(c5),
    c7d: miniSlotFromWindow(c7),
  };
}

function readStatic(file) {
  return readFileSync(join(__dirname, file), 'utf-8');
}

function handlePrefsQuery(data) {
  if (data.account) {
    try {
      const req = JSON.parse(data.account);
      return handleAccountAction(req);
    } catch {
      return { ok: false, prefs: loadPrefs() };
    }
  }
  if (data.calibrate) {
    try {
      const req = JSON.parse(data.calibrate);
      const spec = poolSpec(req?.kind, req?.family);
      const leftPct = Number(req?.leftPct);
      if (!Number.isFinite(leftPct) || leftPct < 0 || leftPct >= 100) {
        return { ok: false, prefs: loadPrefs() };
      }
      const snap = buildWindowPayload(spec.kind, '', spec.family);
      const curTokens = snap.totals?.effectiveTokens || 0;
      const curPrefs = loadPrefs();
      const prev = curPrefs[spec.calKey];

      const deltaTokens = prev ? curTokens - prev.tokens : 0;
      const deltaPct = prev ? prev.leftPct - leftPct : 0;
      let estimatedTarget = null;
      let method = 'anchor';
      const saneMin = Math.max(curTokens, 100_000);
      const saneMax = 500_000_000;
      if (
        prev &&
        deltaTokens >= 100_000 &&
        deltaPct >= 5 &&
        (!snap.isSyncedCycle || Math.abs((prev.resetAtMs || 0) - (snap.windowEndMs || 0)) < 120_000)
      ) {
        const candidate = Math.round(deltaTokens / (deltaPct / 100));
        if (candidate >= saneMin && candidate <= saneMax) {
          estimatedTarget = candidate;
          method = 'delta';
        }
      }
      const accStartMs = activeAccountProfile(curPrefs)?.spans?.[0]?.[0] ?? 0;
      const isFullCycle = accStartMs <= snap.cutoffMs;
      const usedPctNow = 100 - leftPct;
      if (!estimatedTarget && isFullCycle && curTokens >= 100_000 && usedPctNow >= 8) {
        const candidate = Math.round(curTokens / (usedPctNow / 100));
        if (candidate >= saneMin && candidate <= saneMax) {
          estimatedTarget = candidate;
          method = 'single';
        }
      }

      const patch = {
        [spec.calKey]: {
          tokens: curTokens,
          leftPct,
          resetAtMs: snap.isSyncedCycle ? snap.windowEndMs : 0,
        },
      };
      if (estimatedTarget && estimatedTarget >= 10_000) {
        patch[spec.targetKey] = estimatedTarget;
      }
      return { ok: true, method, estimatedTarget, prefs: savePrefs(patch) };
    } catch {
      return { ok: false, prefs: loadPrefs() };
    }
  }
  if (data.set) {
    try {
      const patch = JSON.parse(data.set);
      const cur = loadPrefs();
      const now = Date.now();
      for (const fam of ['gemini', 'claude_gpt']) {
        for (const k of ['5h', '7d']) {
          const spec = poolSpec(k, fam);
          const curReset = Number(cur[spec.resetKey]) || 0;
          if (
            patch?.[spec.resetKey] !== undefined &&
            curReset > 0 &&
            Math.abs((Number(patch[spec.resetKey]) || 0) - curReset) > 120_000
          ) {
            recordCycleHistory(spec.kind, curReset - spec.windowMs, Math.min(curReset, now), cur, 'manual_reset', now, spec.family);
          }
        }
      }
      return { ok: true, prefs: savePrefs(patch) };
    } catch {
      return { ok: false, prefs: loadPrefs() };
    }
  }
  return { ok: true, prefs: loadPrefs() };
}

function handleHistoryQuery(data) {
  const action = data?.action || 'list';
  if (action === 'snapshot') {
    const spec = poolSpec(data?.kind, data?.family);
    const snap = buildWindowPayload(spec.kind, '', spec.family);
    const prefs = loadPrefs();
    const cutoffMs = Number(data?.cutoffMs) > 0 ? Number(data.cutoffMs) : snap.cutoffMs;
    const endMs = Number(data?.endMs) > 0 ? Number(data.endMs) : (snap.windowEndMs || Date.now());
    const validReasons = new Set(['auto_reset', 'manual_reset', 'manual_snapshot']);
    const reason = validReasons.has(data?.reason) ? data.reason : 'manual_snapshot';
    const overridePrefs = { ...prefs };
    if (Number(data?.targetTokens) >= 10_000) {
      overridePrefs[spec.targetKey] = Math.round(Number(data.targetTokens));
    }
    if (data?.calLeftPct !== undefined && data?.calTokens !== undefined) {
      overridePrefs[spec.calKey] = {
        leftPct: Number(data.calLeftPct),
        tokens: Number(data.calTokens),
        resetAtMs: endMs,
      };
    }
    const entry = recordCycleHistory(spec.kind, cutoffMs, endMs, overridePrefs, reason, Date.now(), spec.family);
    return { ok: true, entry, history: loadHistory() };
  }
  if (action === 'delete' && data?.id) {
    const next = loadHistory().filter((h) => h.id !== data.id);
    return { ok: true, history: saveHistory(next) };
  }
  if (action === 'clear') {
    return { ok: true, history: saveHistory([]) };
  }
  return { ok: true, history: loadHistory() };
}

let lastMiniLaunchAt = 0;

function findBrowserExecutable() {
  const home = homedir();
  if (process.platform === 'win32') {
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const localApp = process.env.LOCALAPPDATA || join(home, 'AppData', 'Local');
    const candidates = [
      join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(localApp, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ];
    return candidates.find((p) => existsSync(p)) || null;
  }
  if (process.platform === 'darwin') {
    const candidates = [
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ];
    return candidates.find((p) => existsSync(p)) || 'open';
  }
  const candidates = [
    '/usr/bin/microsoft-edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  return candidates.find((p) => existsSync(p)) || 'xdg-open';
}

function launchMiniBarWindow() {
  const now = Date.now();
  if (now - lastMiniLaunchAt < 1500) {
    return Promise.resolve({ ok: true, launched: false, debounced: true });
  }
  lastMiniLaunchAt = now;

  const browser = findBrowserExecutable();
  if (!browser) {
    return Promise.resolve({ ok: false, error: 'Edge/Chrome not found' });
  }

  const miniUrl = `http://127.0.0.1:${FIXED_PORT || 47890}/mini`;
  let args;
  if (browser === 'open' || browser === 'xdg-open') {
    args = [miniUrl];
  } else {
    const profileDir =
      process.platform === 'win32'
        ? join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'AntigravityContextMini')
        : join(homedir(), '.cache', 'antigravity-context-mini');
    args = [
      `--app=${miniUrl}`,
      '--new-window',
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=520,116',
      '--window-position=24,24',
      `--user-data-dir=${profileDir}`,
    ];
  }

  return new Promise((resolve) => {
    let settled = false;
    try {
      const child = spawn(browser, args, {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.on('error', (err) => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, error: err?.message || String(err) });
        }
      });
      child.unref();
      setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ ok: true, launched: true, pid: child.pid || null, browser });
        }
      }, 250);
    } catch (err) {
      if (!settled) {
        settled = true;
        resolve({ ok: false, error: err?.message || String(err) });
      }
    }
  });
}

function resolveConversationId(requested, fallbackConv) {
  if (requested && requested !== 'auto' && ID_RE.test(requested)) return requested;
  if (requested === 'auto' || !fallbackConv) {
    return listRecentConversations()[0]?.id || '';
  }
  return fallbackConv;
}

function startStandaloneHttpServer(port) {
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const path = url.pathname;
    if (path === '/' || path === '/index.html' || path === '/mini') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(readStatic('index.html'));
      return;
    }
    if (path === '/preload.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end('window.sidecar = window.sidecar || {};');
      return;
    }
    if (path === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, port: server.address()?.port || port }));
      return;
    }
    if (path === '/api/open-mini') {
      launchMiniBarWindow().then((result) => {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(result));
      });
      return;
    }
    if (STATIC[path]) {
      const [file, contentType] = STATIC[path];
      res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
      res.end(readStatic(file));
      return;
    }
    if (path === '/api/context') {
      const conv = resolveConversationId(
        url.searchParams.get('conversationId') || '',
        process.env.ANTIGRAVITY_CONVERSATION_ID || '',
      );
      const etag = url.searchParams.get('etag') || '';
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(buildContextPayload(conv, etag)));
      return;
    }
    if (path === '/api/conversations') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ conversations: listRecentConversations() }));
      return;
    }
    if (path === '/api/rolling5h') {
      const conv = resolveConversationId(url.searchParams.get('conversationId') || '', '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(buildWindowPayload('5h', conv)));
      return;
    }
    if (path === '/api/window') {
      const kind = url.searchParams.get('kind') === '7d' ? '7d' : '5h';
      const family = normFamily(url.searchParams.get('family'));
      const conv = resolveConversationId(url.searchParams.get('conversationId') || '', '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(buildWindowPayload(kind, conv, family)));
      return;
    }
    if (path === '/api/mini') {
      const conv = resolveConversationId(url.searchParams.get('conversationId') || '', '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(buildMiniPayload(conv)));
      return;
    }
    if (path === '/api/prefs') {
      const data = Object.fromEntries(url.searchParams.entries());
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(handlePrefsQuery(data)));
      return;
    }
    if (path === '/api/history') {
      const data = Object.fromEntries(url.searchParams.entries());
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(handleHistoryQuery(data)));
      return;
    }
    res.writeHead(404).end('Not found');
  });

  server.on('error', (err) => {
    console.warn(`[context-window] fixed port ${port} unavailable: ${err.message}`);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`[context-window] mini/standalone server listening on http://127.0.0.1:${server.address().port}`);
  });
  return server;
}

const hasSidecarEnv = Boolean(
  process.env.ANTIGRAVITY_SIDECAR_WEB_PORT &&
  process.env.ANTIGRAVITY_LS_ADDRESS &&
  process.env.ANTIGRAVITY_CSRF_TOKEN &&
  !process.argv.some((a) => a.startsWith('--port=')),
);

let sdk = null;
if (hasSidecarEnv) {
  try {
    sdk = await import('sidecar_sdk');
  } catch {
    sdk = null;
  }
}

if (sdk?.SidecarApp && hasSidecarEnv) {
  const { SidecarApp, Response } = sdk;
  const app = new SidecarApp();

  app.page('/', () => new Response(readStatic('index.html'), {
    contentType: 'text/html; charset=utf-8',
    headers: { 'Cache-Control': 'no-store' },
  }));
  app.page('/mini', () => new Response(readStatic('index.html'), {
    contentType: 'text/html; charset=utf-8',
    headers: { 'Cache-Control': 'no-store' },
  }));
  for (const [route, [file, contentType]] of Object.entries(STATIC)) {
    app.api(route, () => new Response(readStatic(file), {
      contentType,
      headers: { 'Cache-Control': 'no-store' },
    }), 'GET');
  }

  app.api(
    '/api/context',
    (data) => {
      const conv = resolveConversationId(data.conversationId, app.config?.conversationId || '');
      return buildContextPayload(conv, data.etag);
    },
    'GET',
  );

  app.api('/api/conversations', () => ({ conversations: listRecentConversations() }), 'GET');
  app.api(
    '/api/rolling5h',
    (data) => buildWindowPayload('5h', resolveConversationId(data.conversationId, app.config?.conversationId || '')),
    'GET',
  );
  app.api(
    '/api/window',
    (data) => buildWindowPayload(
      data.kind === '7d' ? '7d' : '5h',
      resolveConversationId(data.conversationId, app.config?.conversationId || ''),
      normFamily(data.family),
    ),
    'GET',
  );
  app.api(
    '/api/mini',
    (data) => buildMiniPayload(resolveConversationId(data.conversationId, app.config?.conversationId || '')),
    'GET',
  );
  app.api('/api/prefs', handlePrefsQuery, 'GET');
  app.api('/api/history', handleHistoryQuery, 'GET');
  app.api('/api/health', () => ({ ok: true }), 'GET');
  app.api('/api/open-mini', () => launchMiniBarWindow(), 'GET');

  app.run();
  let fixedServer = null;
  if (FIXED_PORT > 0) {
    fixedServer = startStandaloneHttpServer(FIXED_PORT);
  }
  // Auto-restart when main.mjs itself is updated on disk (Antigravity restart_policy: "always" respawns it).
  if (STARTUP_MTIME > 0) {
    let restarting = false;
    setInterval(() => {
      if (restarting) return;
      const curMtime = statOf(__filename).mtime;
      if (curMtime > 0 && curMtime !== STARTUP_MTIME) {
        restarting = true;
        setTimeout(() => {
          try { fixedServer?.close(); } catch {}
          process.exit(1);
        }, 400);
      }
    }, 2500).unref();
  }
} else {
  const portArg = process.argv.find((a) => a.startsWith('--port='));
  const port = portArg
    ? Number(portArg.slice('--port='.length))
    : Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT ?? FIXED_PORT);
  startStandaloneHttpServer(Number.isFinite(port) ? port : FIXED_PORT);
}
