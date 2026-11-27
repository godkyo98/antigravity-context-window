#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = process.env.PLUGIN_ROOT || join(__dirname, '..');
const DATA_CANDIDATES = [
  join(PLUGIN_ROOT, 'sidecars', 'context-window', '.data'),
  ...(process.env.PLUGIN_DATA ? [process.env.PLUGIN_DATA] : []),
];

const LANG_SPECS = {
  vi: 'Vietnamese (Tiếng Việt)',
  en: 'English',
  ja: 'Japanese (日本語)',
  ko: 'Korean (한국어)',
  zh: 'Simplified Chinese (简体中文)',
};

function readJsonSafe(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf-8'));
  } catch {
    return null;
  }
}

async function readAgentLang() {
  for (const dir of DATA_CANDIDATES) {
    const cfg = readJsonSafe(join(dir, 'agent-lang.json'));
    if (cfg && typeof cfg.agentLang === 'string') return cfg.agentLang;
    const prefs = readJsonSafe(join(dir, 'prefs.json'));
    if (prefs && typeof prefs.agentLang === 'string') return prefs.agentLang;
  }
  try {
    const port = Number(process.env.CONTEXT_WINDOW_PORT || 47890);
    const res = await fetch(`http://127.0.0.1:${port}/api/prefs`, {
      signal: AbortSignal.timeout(350),
    });
    if (res.ok) {
      const json = await res.json();
      if (typeof json?.prefs?.agentLang === 'string') return json.prefs.agentLang;
    }
  } catch {
    // Sidecar standalone server may be disabled; ignore.
  }
  return 'auto';
}

function readHookState() {
  for (const dir of DATA_CANDIDATES) {
    const st = readJsonSafe(join(dir, 'hook-state.json'));
    if (st && typeof st === 'object') return { dir, state: st };
  }
  return { dir: DATA_CANDIDATES[0], state: {} };
}

function writeHookState(dir, stateObj) {
  const entries = Object.entries(stateObj)
    .sort((a, b) => (b[1]?.appliedAt || 0) - (a[1]?.appliedAt || 0))
    .slice(0, 100);
  const trimmed = Object.fromEntries(entries);
  for (const targetDir of [dir, ...DATA_CANDIDATES]) {
    try {
      mkdirSync(targetDir, { recursive: true });
      writeFileSync(join(targetDir, 'hook-state.json'), JSON.stringify(trimmed), 'utf-8');
      return;
    } catch {
      // Try next writable directory.
    }
  }
}

async function main() {
  let rawStdin = '';
  try {
    rawStdin = readFileSync(0, 'utf-8');
  } catch {
    process.stdout.write('{}');
    return;
  }

  let input = {};
  try {
    input = JSON.parse(rawStdin || '{}');
  } catch {
    input = {};
  }

  const convId = String(input?.conversationId || 'default');
  const rawLang = await readAgentLang();
  const agentLang = rawLang === 'auto' || LANG_SPECS[rawLang] ? rawLang : 'auto';
  const { dir, state } = readHookState();
  const prev = state[convId];

  if (prev?.lang === agentLang) {
    process.stdout.write('{}');
    return;
  }

  if (agentLang === 'auto') {
    if (!prev || prev.lang === 'auto') {
      process.stdout.write('{}');
      return;
    }
    state[convId] = { lang: 'auto', appliedAt: Date.now() };
    writeHookState(dir, state);
    process.stdout.write(JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: "Language Preference (Context Window Plugin): The fixed language override has been cleared. Reply naturally in the language of the user's messages.",
          },
        },
      ],
    }));
    return;
  }

  state[convId] = { lang: agentLang, appliedAt: Date.now() };
  writeHookState(dir, state);
  const label = LANG_SPECS[agentLang];
  process.stdout.write(JSON.stringify({
    injectSteps: [
      {
        systemMessage: {
          systemMessage: `Language Preference (Context Window Plugin): Always reply, explain, summarize steps, and write plans/task lists in ${label}, while keeping code identifiers, file paths, CLI commands, and exact technical terms intact.`,
        },
      },
    ],
  }));
}

main().catch(() => {
  process.stdout.write('{}');
});
