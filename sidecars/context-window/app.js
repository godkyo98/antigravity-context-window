(() => {
  const POLL_MS = 1000;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const IS_MINI = location.pathname === '/mini' || params.get('view') === 'mini';

  const THEMES = ['auto', 'light', 'midnight'];

  const I18N = {
    vi: {
      live: 'Live',
      working: 'Đang chạy',
      idle: 'Chờ',
      limitLabel: 'Giới hạn Context (model hiện tại)',
      applyBtn: 'Áp dụng',
      resetBtn: 'Mặc định',
      justResetBtn: 'Mới reset',
      warnLabel: 'Cảnh báo (%)',
      critLabel: 'Nguy hiểm (%)',
      bgLabel: 'Hình nền tùy chỉnh (URL ảnh hoặc để trống)',
      agentLangLabel: 'Ngôn ngữ trả lời của Agent (toàn cục):',
      agentLangAuto: 'Tự động',
      agentLangHint: 'Tự áp dụng cho chat mới & lượt kế tiếp qua Antigravity hook.',
      clearBtn: 'Xóa',
      emptyTitle: 'Đang chờ dữ liệu cuộc hội thoại…',
      emptyDesc: 'Mở một cuộc hội thoại hoặc gửi tin nhắn đầu tiên để theo dõi ống nghiệm Context Window.',
      pickConv: 'Chọn cuộc hội thoại gần đây:',
      legendCached: 'Cached',
      legendFresh: 'Mới',
      legendLeft: 'Còn trống',
      statCache: 'Cache Hit',
      statFresh: 'Input mới (step cuối)',
      statOutput: 'Output (step cuối)',
      statSteps: 'Lượt & Bước',
      chartTitle: 'Tăng trưởng Context theo bước',
      tabSteps: 'Chi tiết bước',
      tabOutline: 'Dàn ý hội thoại',
      newestFirst: 'Mới nhất ↑',
      oldestFirst: 'Cũ nhất ↓',
      normal: 'Ổn định',
      warn: 'Sắp đầy',
      crit: 'Rất đầy',
      sessionAvg: 'TB phiên',
      totalPrefix: 'Tổng phiên',
      userTools: (u, t) => `${u} user · ${t} tool results`,
      noTools: 'Trả lời trực tiếp',
      compacted: 'Compacted',
      customMark: '(tùy chỉnh)',
      noOutline: 'Chưa có lượt hội thoại nào.',
      stepsSuffix: 'bước',
      viewChat: 'Chat hiện tại',
      view5h: 'Hạn mức 5h',
      view7d: 'Hạn mức tuần',
      r5RefLabel: 'Mốc tham chiếu 5h (Input mới + Output):',
      r5SyncLabel: 'Đồng bộ "Resets in" (theo Usage):',
      w7RefLabel: 'Mốc tham chiếu tuần (Input mới + Output):',
      w7SyncLabel: 'Đồng bộ "Resets in" tuần (theo Usage):',
      r5Note: 'Gemini Models · tổng hợp từ log local trong chu kỳ 5h (Claude/GPT tách riêng).',
      w7Note: 'Gemini Models · tổng hợp từ log local trong chu kỳ 7 ngày (Claude/GPT tách riêng).',
      separateNote: (tok, req) => `Claude / GPT (hạn mức riêng, không gộp vào Gemini): ${tok} · ${req} req`,
      separateTag: 'C/GPT · riêng',
      r5InLabel: 'Input mới (5h)',
      r5OutLabel: 'Output (5h)',
      r5CacheLabel: 'Cache Read (5h)',
      r5ReqLabel: 'Lượt gọi & Chat (5h)',
      w7InLabel: 'Input mới (tuần)',
      w7OutLabel: 'Output (tuần)',
      w7CacheLabel: 'Cache Read (tuần)',
      w7ReqLabel: 'Lượt gọi & Chat (tuần)',
      r5ChartTitle: 'Mật độ dùng 5 giờ qua (mỗi cột 15 phút)',
      w7ChartTitle: 'Mật độ dùng 7 ngày qua (mỗi cột 1 ngày)',
      r5TabConvs: 'Theo cuộc chat',
      r5TabModels: 'Theo Model',
      r5TabHistory: 'Lịch sử',
      saveHistBtn: 'Lưu mốc',
      histEmpty: 'Chưa có lịch sử hạn mức. Hệ thống tự lưu mỗi khi hết chu kỳ hoặc bạn bấm "Lưu mốc".',
      histKind5h: '5h',
      histKind7d: 'Tuần',
      histReasonAuto: 'Tự reset',
      histReasonManual: 'Reset tay',
      histReasonSnap: 'Lưu mốc',
      histEstPerPct: (perPct, estLimit) => `1% ≈ ${perPct} · Mốc thực ~${estLimit}`,
      r5Empty: 'Chưa có hoạt động nào trong chu kỳ này.',
      r5ResetPrefix: 'Reset sau',
      r5RollPrefix: 'Ước tính · hết sau',
      r5ResetReady: 'Đã reset · chờ lượt mới',
      r5ActiveNow: 'Đang mở',
      calLabel: 'Đối chiếu theo "% left" trên Usage:',
      calBtn: 'Đối chiếu',
      calAnchored: (pct, tok) => `Đang neo: ${pct}% left @ ${tok} token`,
      leftEstSuffix: 'còn lại',
      planLabel: 'Gói tài khoản (chọn theo Models & Usage — plugin không tự đọc được):',
      onboardKicker: 'Thiết lập lần đầu',
      onboardTitle: 'Chọn gói tài khoản Antigravity',
      onboardDesc: 'Chọn đúng gói trong mục Models & Usage để đặt sẵn mốc 5h & Tuần. Vào trong rồi bạn có thể đồng bộ hoặc chỉnh lại bất cứ lúc nào.',
      planTagFree: '1× Cơ bản',
      planFreeLimits: '5h: 1.75M · Tuần: 8.75M',
      planTagPlus: '2× Free',
      planPlusLimits: '5h: 3.5M · Tuần: 17.5M',
      planTagPro: '4× Free',
      planProLimits: '5h: 7M · Tuần: 35M',
      planTagUltra: '5× Pro',
      planUltraLimits: '5h: 35M · Tuần: 175M',
      chatStripLabel: 'Context chat',
    },
    en: {
      live: 'Live',
      working: 'Running',
      idle: 'Idle',
      limitLabel: 'Context Limit (current model)',
      applyBtn: 'Apply',
      resetBtn: 'Default',
      justResetBtn: 'Just reset',
      warnLabel: 'Warn (%)',
      critLabel: 'Critical (%)',
      bgLabel: 'Custom Wallpaper (image URL or empty)',
      agentLangLabel: 'Agent Reply Language (global):',
      agentLangAuto: 'Auto',
      agentLangHint: 'Applies automatically to new chats & next turns via Antigravity hook.',
      clearBtn: 'Clear',
      emptyTitle: 'Waiting for conversation telemetry…',
      emptyDesc: 'Open a conversation or send a prompt to watch the Context Window vial live.',
      pickConv: 'Recent conversations:',
      legendCached: 'Cached',
      legendFresh: 'Fresh',
      legendLeft: 'Free',
      statCache: 'Cache Hit',
      statFresh: 'Fresh Input (last step)',
      statOutput: 'Output (last step)',
      statSteps: 'Turns & Steps',
      chartTitle: 'Context Growth by Step',
      tabSteps: 'Step Breakdown',
      tabOutline: 'Outline',
      newestFirst: 'Newest ↑',
      oldestFirst: 'Oldest ↓',
      normal: 'Normal',
      warn: 'Warning',
      crit: 'Critical',
      sessionAvg: 'Session avg',
      totalPrefix: 'Session total',
      userTools: (u, t) => `${u} user · ${t} tool results`,
      noTools: 'Direct response',
      compacted: 'Compacted',
      customMark: '(custom)',
      noOutline: 'No conversation turns yet.',
      stepsSuffix: 'steps',
      viewChat: 'Current Chat',
      view5h: '5h Limit',
      view7d: 'Weekly Limit',
      r5RefLabel: '5h Reference (Fresh In + Out):',
      r5SyncLabel: 'Sync "Resets in" (from Usage):',
      w7RefLabel: 'Weekly Reference (Fresh In + Out):',
      w7SyncLabel: 'Sync weekly "Resets in" (from Usage):',
      r5Note: 'Gemini Models · aggregated from local logs in this 5h cycle (Claude/GPT excluded).',
      w7Note: 'Gemini Models · aggregated from local logs in this 7-day cycle (Claude/GPT excluded).',
      separateNote: (tok, req) => `Claude / GPT (separate pool, excluded): ${tok} · ${req} req`,
      separateTag: 'C/GPT · separate',
      r5InLabel: 'Fresh Input (5h)',
      r5OutLabel: 'Output (5h)',
      r5CacheLabel: 'Cache Read (5h)',
      r5ReqLabel: 'Requests & Chats (5h)',
      w7InLabel: 'Fresh Input (7d)',
      w7OutLabel: 'Output (7d)',
      w7CacheLabel: 'Cache Read (7d)',
      w7ReqLabel: 'Requests & Chats (7d)',
      r5ChartTitle: '5-Hour Activity (15m buckets)',
      w7ChartTitle: 'Weekly Activity (1d buckets)',
      r5TabConvs: 'By Chat',
      r5TabModels: 'By Model',
      r5TabHistory: 'History',
      saveHistBtn: 'Snapshot',
      histEmpty: 'No quota history yet. Completed cycles auto-save on reset, or click "Snapshot" anytime.',
      histKind5h: '5h',
      histKind7d: 'Weekly',
      histReasonAuto: 'Auto reset',
      histReasonManual: 'Manual reset',
      histReasonSnap: 'Snapshot',
      histEstPerPct: (perPct, estLimit) => `1% ≈ ${perPct} · Implied ~${estLimit}`,
      r5Empty: 'No activity recorded in this cycle.',
      r5ResetPrefix: 'Resets in',
      r5RollPrefix: 'Rolling · oldest expires',
      r5ResetReady: 'Reset · 100% left',
      r5ActiveNow: 'Active',
      calLabel: 'Anchor to Usage "% left":',
      calBtn: 'Sync %',
      calAnchored: (pct, tok) => `Anchored: ${pct}% left @ ${tok} tokens`,
      leftEstSuffix: 'left',
      planLabel: 'Account Plan (match Models & Usage — not exposed to plugins):',
      onboardKicker: 'First-time Setup',
      onboardTitle: 'Choose your Antigravity Plan',
      onboardDesc: 'Select the plan shown in Models & Usage to prefill 5h & Weekly limits. Once inside, you can sync or calibrate anytime.',
      planTagFree: '1× Free',
      planFreeLimits: '5h: 1.75M · Weekly: 8.75M',
      planTagPlus: '2× Free',
      planPlusLimits: '5h: 3.5M · Weekly: 17.5M',
      planTagPro: '4× Free',
      planProLimits: '5h: 7M · Weekly: 35M',
      planTagUltra: '5× Pro',
      planUltraLimits: '5h: 35M · Weekly: 175M',
      chatStripLabel: 'Chat Context',
    },
  };

  const state = {
    etag: '',
    uiStamp: '',
    bootId: '',
    rollingData: null,
    activeModelId: '',
    viewScope: (() => {
      try {
        const s = sessionStorage.getItem('cw_view_scope');
        return s === '7d' ? '7d' : '5h';
      } catch {
        return '5h';
      }
    })(),
    r5Tab: 'convs',    // 'convs' | 'models'
    lang: 'vi',
    theme: (() => {
      try {
        const saved = localStorage.getItem('cw_prism_theme');
        return THEMES.includes(saved) ? saved : 'auto';
      } catch {
        return 'auto';
      }
    })(),
    standaloneConv: params.get('conversationId') || '',
    settingsOpen: false,
  };

  const currentConv = () => {
    if (window.sidecar?.conversationId) return window.sidecar.conversationId;
    if (params.get('conversationId')) return params.get('conversationId');
    return state.standaloneConv || 'auto';
  };

  async function apiGet(path) {
    const f = window.sidecar?.fetch ? window.sidecar.fetch.bind(window.sidecar) : fetch;
    const res = await f(path, { method: 'GET' });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.json();
  }

  function applyTheme(theme) {
    const chosen = THEMES.includes(theme) ? theme : 'auto';
    state.theme = chosen;
    try { localStorage.setItem('cw_prism_theme', chosen); } catch {}
    const resolved = chosen === 'auto' ? (detectHostDark() ? 'midnight' : 'light') : chosen;
    document.documentElement.setAttribute('data-prism', resolved);
    document.documentElement.dataset.theme = resolved === 'midnight' ? 'dark' : 'light';
    const autoBtn = document.querySelector('#theme-dots .theme-auto-btn');
    if (autoBtn) autoBtn.classList.toggle('active', chosen === 'auto');
    document.querySelectorAll('#theme-dots .theme-dot').forEach((dot) => {
      dot.classList.toggle('active', chosen === 'auto' ? dot.dataset.theme === resolved : dot.dataset.theme === chosen);
    });
  }

  function detectHostDark() {
    const inlineBg = getComputedStyle(document.documentElement).getPropertyValue('--background').trim();
    if (!inlineBg) {
      return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    }
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;color:var(--background, #f4f6fb)';
    document.documentElement.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    const nums = (c.match(/[\d.]+/g) || []).map(Number);
    if (nums.length < 3) return false;
    const scale = c.startsWith('color(') ? 1 : 255;
    const [r, g, b] = nums.slice(0, 3).map((v) => v / scale);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum < 0.5;
  }

  function syncScheme() {
    if (state.theme === 'auto') {
      applyTheme('auto');
    }
  }

  applyTheme(state.theme);
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', syncScheme);
  new MutationObserver(syncScheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style'],
  });

  function applyBackgroundImage(url) {
    const layer = $('bg-layer');
    if (!layer) return;
    const clean = String(url || '').trim();
    if (/^https?:\/\/\S+$/i.test(clean) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(clean)) {
      layer.style.backgroundImage = `url("${clean.replace(/"/g, '%22')}")`;
    } else {
      layer.style.backgroundImage = '';
    }
  }

  function fmtCompact(n) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
    if (abs >= 10_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    if (abs >= 1_000) return `${(v / 1_000).toFixed(2).replace(/0$/, '').replace(/\.$/, '')}K`;
    return String(v);
  }

  function fmtInt(n) {
    return (Number(n) || 0).toLocaleString('en-US');
  }

  const timeFmt = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  function fmtTime(iso) {
    if (!iso) return '';
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? timeFmt.format(new Date(ms)) : '';
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  function applyTranslations() {
    const t = I18N[state.lang] || I18N.vi;
    $('btn-lang').textContent = state.lang.toUpperCase();
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (typeof t[k] === 'string') el.textContent = t[k];
    });
  }

  function updateActivityIndicator(isActive) {
    const pill = $('live-pill');
    if (pill) pill.classList.toggle('working', Boolean(isActive));
  }

  function renderMiniQuotaSlot(prefix, slot, warnPct, critPct, lang) {
    const pct = Math.min(100, Math.max(0, Number(slot?.pct) || 0));
    const left = Math.max(0, Math.round(100 - pct));
    const level = pct >= critPct ? 'crit' : pct >= warnPct ? 'warn' : 'ok';
    const track = $(`mini-${prefix}-track`);
    track.className = `mini-track mini-q-track ${level === 'ok' ? '' : level}`;
    $(`mini-${prefix}-fill`).style.width = `${pct.toFixed(1)}%`;
    const pctEl = $(`mini-${prefix}-pct`);
    pctEl.className = `mini-q-pct ${level === 'ok' ? '' : level}`;
    pctEl.textContent = `${left}% ${lang === 'en' ? 'left' : 'còn'}`;
    pctEl.title = `${pct.toFixed(1)}% used (${fmtCompact(slot?.eff || 0)} / ${fmtCompact(slot?.target || 0)})`;
    const resetEl = $(`mini-${prefix}-reset`);
    resetEl.textContent = slot?.awaitingFirstTurn ? 'reset' : slot?.resetInMs > 0 ? fmtDur(slot.resetInMs) : '—';
  }

  function renderMini(data) {
    const chat = data?.activeChat || data;
    const prefs = data?.prefs;
    if (prefs?.lang && prefs.lang !== state.lang) state.lang = prefs.lang;
    if (prefs?.theme && prefs.theme !== state.theme) applyTheme(prefs.theme);
    const warnPct = prefs?.warnPct ?? 75;
    const critPct = prefs?.critPct ?? 90;

    const hasChat = Boolean(chat?.found && chat?.current && chat?.model);
    const dot = $('mini-dot');
    dot.style.opacity = hasChat ? '1' : '0.4';
    dot.classList.toggle('working', Boolean(chat?.summary?.isActive));
    updateActivityIndicator(Boolean(chat?.summary?.isActive));
    if (!hasChat) {
      $('mini-model').textContent = 'Waiting…';
      $('mini-pct').textContent = '0.0%';
      $('mini-ratio').textContent = '—';
      $('mini-cache').textContent = 'C 0%';
      $('mini-bar-cached').style.width = '0%';
      $('mini-bar-fresh').style.width = '0%';
    } else {
      const { model, current } = chat;
      const pct = Math.min(100, Math.max(0, current.usagePct));
      const level = pct >= critPct ? 'crit' : pct >= warnPct ? 'warn' : 'ok';

      $('mini-model').textContent = model.label.replace(/\s*\([^)]*\)/g, '');
      $('mini-model').title = `${model.id} · ${chat.conversationId || ''}`;
      $('mini-pct').textContent = `${pct.toFixed(1)}%`;
      $('mini-ratio').textContent = `${fmtCompact(current.usedTokens)}/${fmtCompact(model.limit)}`;
      $('mini-cache').textContent = `C ${Math.round(current.cacheHitPct)}%`;
      $('mini-expand-btn').href = `/?conversationId=${encodeURIComponent(chat.conversationId || 'auto')}`;

      const cachedW = model.limit > 0 ? Math.min(100, (current.cachedTokens / model.limit) * 100) : 0;
      const freshW = model.limit > 0 ? Math.min(100 - cachedW, (current.freshTokens / model.limit) * 100) : 0;
      const track = $('mini-track');
      track.className = `mini-track ${level === 'ok' ? '' : level}`;
      track.setAttribute('aria-valuenow', String(Math.round(pct)));
      $('mini-bar-cached').style.width = `${cachedW.toFixed(2)}%`;
      $('mini-bar-fresh').style.width = `${freshW.toFixed(2)}%`;
    }

    if (data?.q5h) renderMiniQuotaSlot('5h', data.q5h, warnPct, critPct, state.lang);
    if (data?.q7d) renderMiniQuotaSlot('7d', data.q7d, warnPct, critPct, state.lang);
  }

  function fmtDur(ms) {
    const s = Math.max(0, Math.round((ms || 0) / 1000));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
    if (m > 0) return `${m}m`;
    return `${s}s`;
  }

  function syncOnboarding(prefs) {
    if (IS_MINI || !prefs) return false;
    const needsSetup = !prefs.planConfigured;
    $('onboarding-view').classList.toggle('hidden', !needsSetup);
    $('conv-meta').classList.toggle('hidden', needsSetup);
    $('btn-settings').classList.toggle('hidden', needsSetup);
    if (needsSetup) {
      state.settingsOpen = false;
      $('settings-panel').classList.add('hidden');
      $('btn-settings').setAttribute('aria-expanded', 'false');
      $('rolling-view').classList.add('hidden');
      return true;
    }
    return false;
  }

  function renderCompactChatStrip(activeChat, prefs) {
    const t = I18N[state.lang] || I18N.vi;
    const strip = $('chat-compact-strip');
    const convId = activeChat?.conversationId || currentConv();
    const chip = $('conv-id-chip');
    if (convId && convId !== 'auto') {
      chip.textContent = convId.slice(0, 8);
      chip.title = convId;
      chip.classList.remove('hidden');
    } else {
      chip.classList.add('hidden');
    }

    const isWorking = Boolean(activeChat?.summary?.isActive);
    updateActivityIndicator(isWorking);
    $('live-pill').classList.remove('stale');
    $('live-label').textContent = isWorking ? t.working : t.live;

    if (!activeChat?.found || !activeChat?.current || !activeChat?.model) {
      state.activeModelId = '';
      $('model-badge').textContent = '—';
      $('model-badge').title = '';
      strip.classList.add('hidden');
      return;
    }

    const { model, current, summary } = activeChat;
    state.activeModelId = model.id || '';
    $('model-badge').textContent = `${model.label}${model.isCustomLimit ? ` ${t.customMark}` : ''}`;
    $('model-badge').title = model.id || '';
    $('custom-limit-input').value = model.limit;
    document.querySelectorAll('#limit-presets .preset-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.limit) === model.limit);
    });

    const warnPct = prefs?.warnPct ?? 75;
    const critPct = prefs?.critPct ?? 90;
    const pct = Math.min(100, Math.max(0, current.usagePct));
    const level = pct >= critPct ? 'crit' : pct >= warnPct ? 'warn' : 'ok';

    strip.classList.remove('hidden');
    const cachedW = model.limit > 0 ? Math.min(100, (current.cachedTokens / model.limit) * 100) : 0;
    const freshW = model.limit > 0 ? Math.min(100 - cachedW, (current.freshTokens / model.limit) * 100) : 0;
    const track = $('chat-strip-track');
    track.className = `mini-track strip-track ${level === 'ok' ? '' : level}`;
    track.setAttribute('aria-valuenow', String(Math.round(pct)));
    $('chat-strip-bar-cached').style.width = `${cachedW.toFixed(2)}%`;
    $('chat-strip-bar-fresh').style.width = `${freshW.toFixed(2)}%`;

    const pctEl = $('chat-strip-pct');
    pctEl.className = `strip-pct ${level === 'ok' ? '' : level}`;
    pctEl.textContent = `${pct.toFixed(1)}%`;
    $('chat-strip-ratio').textContent = `${fmtCompact(current.usedTokens)} / ${fmtCompact(model.limit)}`;
    $('chat-strip-cache').textContent = `C ${Math.round(current.cacheHitPct)}%`;

    const compEl = $('chat-strip-compacted');
    if (summary?.compactionCount > 0) {
      compEl.textContent = `${t.compacted} ×${summary.compactionCount}`;
      compEl.classList.remove('hidden');
    } else {
      compEl.classList.add('hidden');
    }
  }

  function renderWindowView(payload) {
    const t = I18N[state.lang] || I18N.vi;
    if (!payload) return;
    const is7d = payload.kind === '7d';
    const { totals, families, plan, reference, resetInMs, isSyncedCycle, awaitingFirstTurn, buckets, byModel, conversations, history, activeConversationId, activeChat, prefs } = payload;
    if (prefs?.lang && prefs.lang !== state.lang) {
      state.lang = prefs.lang;
      applyTranslations();
    }
    if (prefs?.theme && prefs.theme !== state.theme) {
      applyTheme(prefs.theme);
    }
    if (syncOnboarding(prefs)) return;
    $('rolling-view').classList.remove('hidden');
    renderCompactChatStrip(activeChat, prefs);
    if (plan) {
      const badge = $('plan-badge');
      badge.textContent = plan.label;
      badge.classList.remove('hidden');
      document.querySelectorAll('#plan-presets .preset-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.plan === plan.id);
      });
    }

    $('r5-effective').textContent = fmtCompact(totals.effectiveTokens);
    const estLeft = Math.max(0, 100 - reference.pct);
    $('r5-pct').textContent = `${Math.min(999, reference.pct).toFixed(1)}% · ~${estLeft.toFixed(0)}% ${t.leftEstSuffix}`;
    $('r5-target').textContent = fmtCompact(reference.targetTokens);

    $('r5-note').textContent = is7d ? t.w7Note : t.r5Note;
    $('r5-in-label').textContent = is7d ? t.w7InLabel : t.r5InLabel;
    $('r5-out-label').textContent = is7d ? t.w7OutLabel : t.r5OutLabel;
    $('r5-cache-label').textContent = is7d ? t.w7CacheLabel : t.r5CacheLabel;
    $('r5-req-label').textContent = is7d ? t.w7ReqLabel : t.r5ReqLabel;
    $('r5-chart-title').textContent = is7d ? t.w7ChartTitle : t.r5ChartTitle;

    const warnPct = prefs?.warnPct ?? 75;
    const critPct = prefs?.critPct ?? 90;
    const resetTag = $('r5-reset-tag');
    if (awaitingFirstTurn) {
      resetTag.className = 'status-tag ok';
      resetTag.textContent = t.r5ResetReady;
    } else if (resetInMs > 0 && (isSyncedCycle || totals.requests > 0)) {
      resetTag.className = `status-tag ${reference.pct >= critPct ? 'crit' : reference.pct >= warnPct ? 'warn' : 'ok'}`;
      const prefix = isSyncedCycle ? t.r5ResetPrefix : t.r5RollPrefix;
      resetTag.textContent = `${prefix} ${fmtDur(resetInMs)}`;
    } else {
      resetTag.className = 'status-tag ok';
      resetTag.textContent = t.idle;
    }

    if (resetInMs > 0) {
      const totalMins = Math.max(0, Math.round(resetInMs / 60_000));
      if (is7d) {
        const totalHours = Math.round(resetInMs / 3600_000);
        $('w7-sync-d').placeholder = String(Math.floor(totalHours / 24));
        $('w7-sync-h').placeholder = String(totalHours % 24);
      } else {
        $('r5-sync-h').placeholder = String(Math.floor(totalMins / 60));
        $('r5-sync-m').placeholder = String(totalMins % 60);
      }
    }

    $('warn-pct-input').value = warnPct;
    $('crit-pct-input').value = critPct;
    const curAgentLang = prefs?.agentLang || 'auto';
    document.querySelectorAll('#agent-lang-presets .preset-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.agentLang === curAgentLang);
    });
    if (prefs?.bgImage !== undefined) {
      $('bg-image-input').value = prefs.bgImage || '';
      applyBackgroundImage(prefs.bgImage);
    }
    const calInput = $(is7d ? 'w7-cal-left' : 'r5-cal-left');
    const calClear = $(is7d ? 'w7-cal-clear' : 'r5-cal-clear');
    const calStatus = $(is7d ? 'w7-cal-status' : 'r5-cal-status');
    calInput.placeholder = String(Math.min(99, Math.max(0, Math.round(estLeft))));
    const activeCal = reference.calibrated;
    if (activeCal) {
      calClear.classList.remove('hidden');
      calStatus.textContent = t.calAnchored(activeCal.leftPct, fmtCompact(activeCal.tokens));
      calStatus.classList.remove('hidden');
    } else {
      calClear.classList.add('hidden');
      calStatus.classList.add('hidden');
    }
    if (is7d) {
      $('w7-custom-target-input').value = reference.targetTokens;
      document.querySelectorAll('#w7-presets .preset-btn').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.target) === reference.targetTokens);
      });
    } else {
      $('r5-custom-target-input').value = reference.targetTokens;
      document.querySelectorAll('#r5-presets .preset-btn').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.target) === reference.targetTokens);
      });
    }

    const barTotalPct = Math.min(100, Math.max(0, reference.pct));
    const effSum = totals.uncachedInput + totals.output;
    const inW = effSum > 0 ? (totals.uncachedInput / effSum) * barTotalPct : barTotalPct;
    const outW = effSum > 0 ? Math.max(0, barTotalPct - inW) : 0;
    const track = $('r5-track');
    const level = reference.pct >= critPct ? 'crit' : reference.pct >= warnPct ? 'warn' : 'ok';
    track.className = `progress-track ${level === 'ok' ? '' : level}`;
    track.setAttribute('aria-valuenow', String(Math.round(Math.min(100, reference.pct))));
    $('r5-bar-in').style.width = `${inW.toFixed(2)}%`;
    $('r5-bar-out').style.width = `${outW.toFixed(2)}%`;

    $('r5-in-val').textContent = fmtCompact(totals.uncachedInput);
    $('r5-in-sub').textContent = families?.claude_gpt?.requests > 0
      ? `Gemini · ${t.separateTag}: ${fmtCompact(families.claude_gpt.effectiveTokens)}`
      : 'Gemini Uncached';
    const sepNote = $('r5-separate-note');
    if (families?.claude_gpt?.requests > 0) {
      sepNote.textContent = t.separateNote(fmtCompact(families.claude_gpt.effectiveTokens), families.claude_gpt.requests);
      sepNote.classList.remove('hidden');
    } else {
      sepNote.classList.add('hidden');
    }
    $('r5-out-val').textContent = fmtCompact(totals.output);
    $('r5-cache-val').textContent = fmtCompact(totals.cacheRead);
    $('r5-cache-sub').textContent = `${totals.cacheHitPct}% cache hit`;
    $('r5-req-val').textContent = String(totals.requests);
    $('r5-req-sub').textContent = `${totals.conversations} chat`;
    $('r5-updated').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

    const svg = $('r5-chart');
    const info = $('r5-chart-info');
    if (buckets?.length) {
      const W = 320;
      const H = 76;
      const padY = 4;
      const maxEff = Math.max(...buckets.map((b) => b.effectiveTokens), 1);
      const gap = buckets.length <= 10 ? 4 : 2;
      const barW = (W - gap * (buckets.length - 1)) / buckets.length;
      svg.innerHTML = buckets
        .map((b, i) => {
          const h = b.requests > 0 ? Math.max(4, Math.round((b.effectiveTokens / maxEff) * (H - padY * 2))) : 2;
          const x = Math.round(i * (barW + gap) * 10) / 10;
          const y = H - padY - h;
          const opacity = b.requests > 0 ? '1' : '0.25';
          return `<rect class="chart-bar" style="opacity:${opacity}" data-idx="${i}" x="${x}" y="${y}" width="${barW.toFixed(1)}" height="${h}" rx="1.5"/>`;
        })
        .join('');

      const showTip = (idx) => {
        const b = buckets[idx];
        if (!b) return;
        if (is7d) {
          const dStr = new Date(b.startMs).toLocaleDateString([], { day: '2-digit', month: '2-digit' });
          info.textContent = `${dStr} · ${b.requests} req · ${fmtCompact(b.effectiveTokens)}`;
        } else {
          const sT = new Date(b.startMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
          const eT = new Date(b.endMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
          info.textContent = `${sT}–${eT} · ${b.requests} req · ${fmtCompact(b.effectiveTokens)}`;
        }
      };
      const lastNonEmpty = [...buckets].reverse().findIndex((b) => b.requests > 0);
      showTip(lastNonEmpty >= 0 ? buckets.length - 1 - lastNonEmpty : buckets.length - 1);
      svg.querySelectorAll('.chart-bar').forEach((rect) => {
        rect.addEventListener('mouseenter', () => showTip(Number(rect.getAttribute('data-idx'))));
      });
    }

    // By Conversation list
    const convsEl = $('r5-convs-list');
    if (!conversations?.length) {
      convsEl.innerHTML = `<div class="muted" style="padding:10px 4px;font-size:12px;">${esc(t.r5Empty)}</div>`;
    } else {
      convsEl.innerHTML = conversations
        .map((c) => {
          const isCur = activeConversationId && c.id === activeConversationId;
          return `
            <div class="step-row">
              <div class="step-top">
                <span class="step-left">
                  <span class="step-num">${esc(c.id.slice(0, 8))}</span>
                  ${isCur ? `<span class="active-conv-pill">${esc(t.r5ActiveNow)}</span>` : ''}
                  ${c.family === 'claude_gpt' ? `<span class="tool-chip">${esc(t.separateTag)}</span>` : ''}
                  <span class="step-time">${esc(c.model)}</span>
                </span>
                <span class="step-nums">
                  <span>${fmtCompact(c.effectiveTokens)}</span>
                </span>
              </div>
              <div class="outline-prompt">${esc(c.preview)}</div>
              <div class="step-tools">
                <span class="tool-chip">${c.requests} req</span>
                <span class="tool-chip">in ${fmtCompact(c.uncachedInput)}</span>
                <span class="tool-chip">out ${fmtCompact(c.output)}</span>
                <span class="step-cache-note">cache ${fmtCompact(c.cacheRead)}</span>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // By Model list
    const modelsEl = $('r5-models-list');
    if (!byModel?.length) {
      modelsEl.innerHTML = `<div class="muted" style="padding:10px 4px;font-size:12px;">${esc(t.r5Empty)}</div>`;
    } else {
      modelsEl.innerHTML = byModel
        .map((m) => `
          <div class="step-row">
            <div class="step-top">
              <span class="step-left">
                <span class="step-num">${esc(m.label)}</span>
                ${m.family === 'claude_gpt' ? `<span class="tool-chip">${esc(t.separateTag)}</span>` : ''}
              </span>
              <span class="step-nums">
                <span>${fmtCompact(m.effectiveTokens)}</span>
              </span>
            </div>
            <div class="step-tools">
              <span class="tool-chip">${m.requests} req</span>
              <span class="tool-chip">in ${fmtCompact(m.uncachedInput)}</span>
              <span class="tool-chip">out ${fmtCompact(m.output)}</span>
              <span class="step-cache-note">cache ${fmtCompact(m.cacheRead)}</span>
            </div>
          </div>
        `)
        .join('');
    }

    // History list
    const histEl = $('r5-history-list');
    const clearHistBtn = $('btn-clear-history');
    if (clearHistBtn) clearHistBtn.classList.toggle('hidden', !history?.length);
    if (!history?.length) {
      histEl.innerHTML = `<div class="muted" style="padding:10px 4px;font-size:12px;">${esc(t.histEmpty)}</div>`;
    } else {
      const fmtSpan = (startMs, endMs) => {
        const dFmt = { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false };
        const a = new Date(startMs).toLocaleString([], dFmt);
        const b = new Date(endMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
        return `${a} → ${b}`;
      };
      histEl.innerHTML = history
        .map((h) => {
          const kindLabel = h.kind === '7d' ? t.histKind7d : t.histKind5h;
          const reasonLabel = h.reason === 'manual_snapshot' ? t.histReasonSnap : h.reason === 'manual_reset' ? t.histReasonManual : t.histReasonAuto;
          const planLabel = plan?.presets?.[h.plan]?.label || h.plan || '';
          const estLine = h.tokensPerPct && h.impliedLimit
            ? `<div class="muted" style="font-size:11px;">${esc(t.histEstPerPct(fmtCompact(h.tokensPerPct), fmtCompact(h.impliedLimit)))}</div>`
            : '';
          return `
            <div class="step-row">
              <div class="step-top">
                <span class="step-left">
                  <span class="active-conv-pill">${esc(kindLabel)}</span>
                  <span class="step-num">${esc(planLabel)}</span>
                  <span class="tool-chip">${esc(reasonLabel)}</span>
                </span>
                <span class="step-nums">
                  <span>${fmtCompact(h.effectiveTokens)}</span>
                  <span class="delta-badge">${h.usedPct}%</span>
                  <button type="button" class="ghost-btn small-btn hist-del-btn" data-del-id="${esc(h.id)}" title="Xóa">×</button>
                </span>
              </div>
              <div class="step-time">${esc(fmtSpan(h.cutoffMs, h.endMs))} · ${h.calLeftPct !== null && h.calLeftPct !== undefined ? `Usage: ${h.calLeftPct}% left` : `Ref: ${fmtCompact(h.targetTokens)}`}</div>
              ${estLine}
              <div class="step-tools">
                <span class="tool-chip">${h.requests} req</span>
                <span class="tool-chip">in ${fmtCompact(h.uncachedInput)}</span>
                <span class="tool-chip">out ${fmtCompact(h.output)}</span>
                <span class="step-cache-note">cache ${fmtCompact(h.cacheRead)} (${h.cacheHitPct}%)</span>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  function syncSettingsScope() {
    $('settings-plan').classList.remove('hidden');
    $('settings-chat').classList.remove('hidden');
    $('settings-5h').classList.toggle('hidden', state.viewScope !== '5h');
    $('settings-7d').classList.toggle('hidden', state.viewScope !== '7d');
  }

  function switchViewScope(scope) {
    state.viewScope = scope === '7d' ? '7d' : '5h';
    try { sessionStorage.setItem('cw_view_scope', state.viewScope); } catch {}
    $('view-tab-5h').classList.toggle('active', state.viewScope === '5h');
    $('view-tab-7d').classList.toggle('active', state.viewScope === '7d');
    $('view-tab-5h').setAttribute('aria-selected', String(state.viewScope === '5h'));
    $('view-tab-7d').setAttribute('aria-selected', String(state.viewScope === '7d'));
    syncSettingsScope();
    pollWindow(state.viewScope);
  }

  function checkHotReload(res) {
    if (res?.uiStamp) {
      if (state.uiStamp && res.uiStamp !== state.uiStamp) {
        const [oldH, oldC, oldJ] = state.uiStamp.split(':');
        const [newH, newC, newJ] = res.uiStamp.split(':');
        state.uiStamp = res.uiStamp;
        // If only CSS changed, hot-swap stylesheet in-place without losing scroll/tab state
        if (oldH === newH && oldJ === newJ && oldC !== newC) {
          const link = $('main-css');
          if (link) {
            link.href = `/styles.css?v=${encodeURIComponent(newC)}`;
            return false;
          }
        }
        location.reload();
        return true;
      }
      state.uiStamp = res.uiStamp;
    }
    if (res?.bootId) {
      if (state.bootId && res.bootId !== state.bootId) {
        state.bootId = res.bootId;
        location.reload();
        return true;
      }
      state.bootId = res.bootId;
    }
    return false;
  }

  async function pollWindow(kind = state.viewScope) {
    if (IS_MINI || (kind !== '5h' && kind !== '7d')) return;
    try {
      const conv = currentConv();
      const qs = new URLSearchParams({ kind });
      if (conv) qs.set('conversationId', conv);
      const res = await apiGet(`/api/window?${qs.toString()}`);
      if (checkHotReload(res)) return;
      if (state.viewScope !== kind) return;
      state.rollingData = res;
      renderWindowView(res);
    } catch {
      // Keep last good view
    }
  }

  async function savePrefsPatch(patch) {
    try {
      const q = encodeURIComponent(JSON.stringify(patch));
      const res = await apiGet(`/api/prefs?set=${q}`);
      if (res?.prefs?.lang) {
        state.lang = res.prefs.lang;
        applyTranslations();
      }
      if (res?.prefs?.theme) {
        applyTheme(res.prefs.theme);
      }
      state.etag = '';
      await poll();
    } catch {
      // Ignore network hiccup
    }
  }

  async function poll() {
    if (!IS_MINI) {
      await pollWindow(state.viewScope);
      return;
    }
    const conv = currentConv();
    try {
      const qs = new URLSearchParams({ conversationId: conv || 'auto' });
      const res = await apiGet(`/api/mini?${qs.toString()}`);
      if (checkHotReload(res)) return;
      renderMini(res);
    } catch {
      // Keep last good view
    }
  }

  async function calibrateWindow(kind, inputId, btnId) {
    const val = Number($(inputId).value);
    if (!Number.isFinite(val) || val < 0 || val >= 100) return;
    const btn = $(btnId);
    const old = btn.textContent;
    try {
      const q = encodeURIComponent(JSON.stringify({ kind, leftPct: val }));
      const res = await apiGet(`/api/prefs?calibrate=${q}`);
      if (res?.ok) {
        btn.textContent = res.method === 'delta' ? 'Δ OK!' : 'OK!';
        setTimeout(() => { btn.textContent = old; }, 1600);
        await pollWindow(kind);
      }
    } catch {
      // Ignore
    }
  }

  // UI Events
  $('view-tab-5h').addEventListener('click', () => switchViewScope('5h'));
  $('view-tab-7d').addEventListener('click', () => switchViewScope('7d'));

  $('onboarding-plans').addEventListener('click', async (e) => {
    const card = e.target.closest('.plan-choice-card');
    if (!card) return;
    const plan = card.dataset.plan;
    if (!plan) return;
    const cards = document.querySelectorAll('#onboarding-plans .plan-choice-card');
    cards.forEach((b) => { b.disabled = true; });
    try {
      await savePrefsPatch({ plan, planConfigured: true });
    } finally {
      cards.forEach((b) => { b.disabled = false; });
    }
  });

  $('plan-presets').addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-btn');
    if (!btn) return;
    const plan = btn.dataset.plan;
    if (!plan) return;
    savePrefsPatch({ plan }).then(() => pollWindow(state.viewScope));
  });

  $('agent-lang-presets').addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-btn');
    if (!btn) return;
    const agentLang = btn.dataset.agentLang;
    if (!agentLang) return;
    savePrefsPatch({ agentLang }).then(() => pollWindow(state.viewScope));
  });

  $('r5-sync-btn').addEventListener('click', () => {
    const h = Math.max(0, Math.min(5, Number($('r5-sync-h').value) || 0));
    const m = Math.max(0, Math.min(59, Number($('r5-sync-m').value) || 0));
    const totalMs = (h * 60 + m) * 60_000;
    if (totalMs <= 0 || totalMs > 5 * 3600_000) return;
    savePrefsPatch({ cycleResetAtMs: Date.now() + totalMs }).then(() => pollWindow('5h'));
  });

  $('r5-just-reset').addEventListener('click', () => {
    $('r5-sync-h').value = '';
    $('r5-sync-m').value = '';
    $('r5-cal-left').value = '';
    savePrefsPatch({ cycleResetAtMs: Date.now() + 5 * 3600_000, cal5h: null }).then(() => pollWindow('5h'));
  });

  $('r5-sync-clear').addEventListener('click', () => {
    $('r5-sync-h').value = '';
    $('r5-sync-m').value = '';
    savePrefsPatch({ cycleResetAtMs: 0 }).then(() => pollWindow('5h'));
  });

  $('r5-presets').addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-btn');
    if (!btn) return;
    const target = Number(btn.dataset.target);
    if (!target) return;
    savePrefsPatch({ rolling5hTarget: target }).then(() => pollWindow('5h'));
  });

  $('r5-apply-target').addEventListener('click', () => {
    const target = Number($('r5-custom-target-input').value);
    if (!Number.isFinite(target) || target < 10_000) return;
    savePrefsPatch({ rolling5hTarget: Math.round(target) }).then(() => pollWindow('5h'));
  });

  $('r5-cal-btn').addEventListener('click', () => calibrateWindow('5h', 'r5-cal-left', 'r5-cal-btn'));
  $('r5-cal-clear').addEventListener('click', () => {
    $('r5-cal-left').value = '';
    savePrefsPatch({ cal5h: null }).then(() => pollWindow('5h'));
  });

  $('w7-sync-btn').addEventListener('click', () => {
    const d = Math.max(0, Math.min(7, Number($('w7-sync-d').value) || 0));
    const h = Math.max(0, Math.min(23, Number($('w7-sync-h').value) || 0));
    const totalMs = (d * 24 + h) * 3600_000;
    if (totalMs <= 0 || totalMs > 7 * 24 * 3600_000) return;
    savePrefsPatch({ weeklyResetAtMs: Date.now() + totalMs }).then(() => pollWindow('7d'));
  });

  $('w7-just-reset').addEventListener('click', () => {
    $('w7-sync-d').value = '';
    $('w7-sync-h').value = '';
    $('w7-cal-left').value = '';
    savePrefsPatch({ weeklyResetAtMs: Date.now() + 7 * 24 * 3600_000, cal7d: null }).then(() => pollWindow('7d'));
  });

  $('w7-sync-clear').addEventListener('click', () => {
    $('w7-sync-d').value = '';
    $('w7-sync-h').value = '';
    savePrefsPatch({ weeklyResetAtMs: 0 }).then(() => pollWindow('7d'));
  });

  $('w7-presets').addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-btn');
    if (!btn) return;
    const target = Number(btn.dataset.target);
    if (!target) return;
    savePrefsPatch({ weeklyTarget: target }).then(() => pollWindow('7d'));
  });

  $('w7-apply-target').addEventListener('click', () => {
    const target = Number($('w7-custom-target-input').value);
    if (!Number.isFinite(target) || target < 10_000) return;
    savePrefsPatch({ weeklyTarget: Math.round(target) }).then(() => pollWindow('7d'));
  });

  $('w7-cal-btn').addEventListener('click', () => calibrateWindow('7d', 'w7-cal-left', 'w7-cal-btn'));
  $('w7-cal-clear').addEventListener('click', () => {
    $('w7-cal-left').value = '';
    savePrefsPatch({ cal7d: null }).then(() => pollWindow('7d'));
  });

  function switchBreakdownTab(tab) {
    state.r5Tab = tab;
    $('r5-tab-convs').classList.toggle('active', tab === 'convs');
    $('r5-tab-models').classList.toggle('active', tab === 'models');
    $('r5-tab-history').classList.toggle('active', tab === 'history');
    $('r5-convs-list').classList.toggle('hidden', tab !== 'convs');
    $('r5-models-list').classList.toggle('hidden', tab !== 'models');
    $('r5-history-list').classList.toggle('hidden', tab !== 'history');
    $('r5-history-actions').classList.toggle('hidden', tab !== 'history');
    $('r5-updated').classList.toggle('hidden', tab === 'history');
  }

  $('r5-tab-convs').addEventListener('click', () => switchBreakdownTab('convs'));
  $('r5-tab-models').addEventListener('click', () => switchBreakdownTab('models'));
  $('r5-tab-history').addEventListener('click', () => switchBreakdownTab('history'));

  $('btn-save-history').addEventListener('click', async () => {
    const btn = $('btn-save-history');
    const old = btn.textContent;
    try {
      await apiGet(`/api/history?action=snapshot&kind=${encodeURIComponent(state.viewScope)}`);
      btn.textContent = 'OK!';
      setTimeout(() => { btn.textContent = old; }, 1200);
      await pollWindow(state.viewScope);
    } catch {
      // Ignore
    }
  });

  $('btn-clear-history').addEventListener('click', async () => {
    try {
      await apiGet('/api/history?action=clear');
      await pollWindow(state.viewScope);
    } catch {
      // Ignore
    }
  });

  $('r5-history-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('.hist-del-btn');
    if (!btn) return;
    const id = btn.dataset.delId;
    if (!id) return;
    try {
      await apiGet(`/api/history?action=delete&id=${encodeURIComponent(id)}`);
      await pollWindow(state.viewScope);
    } catch {
      // Ignore
    }
  });

  $('theme-dots').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme]');
    if (!btn) return;
    const t = btn.dataset.theme;
    applyTheme(t);
    savePrefsPatch({ theme: t });
  });

  $('btn-open-mini').addEventListener('click', async () => {
    const btn = $('btn-open-mini');
    const old = btn.textContent;
    const miniUrl = 'http://127.0.0.1:47890/mini';
    try {
      const res = await apiGet('/api/open-mini');
      if (res?.ok && res?.pid) {
        btn.textContent = state.lang === 'vi' ? 'Đã mở!' : 'Opened!';
        setTimeout(() => { btn.textContent = old; }, 1600);
        return;
      }
    } catch {
      // Fallback
    }
    try {
      await navigator.clipboard.writeText(miniUrl);
      btn.textContent = state.lang === 'vi' ? 'Đã chép URL' : 'Copied URL';
      setTimeout(() => { btn.textContent = old; }, 1800);
    } catch {
      window.open(miniUrl, '_blank', 'noopener,noreferrer');
    }
  });

  $('btn-lang').addEventListener('click', () => {
    const next = state.lang === 'vi' ? 'en' : 'vi';
    state.lang = next;
    applyTranslations();
    if (state.rollingData) renderWindowView(state.rollingData);
    savePrefsPatch({ lang: next });
  });

  $('btn-settings').addEventListener('click', () => {
    syncSettingsScope();
    state.settingsOpen = !state.settingsOpen;
    $('settings-panel').classList.toggle('hidden', !state.settingsOpen);
    $('btn-settings').setAttribute('aria-expanded', String(state.settingsOpen));
  });

  $('limit-presets').addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-btn');
    if (!btn) return;
    const limit = Number(btn.dataset.limit);
    const modelId = state.activeModelId;
    if (!modelId || !limit) return;
    savePrefsPatch({ modelLimits: { [modelId]: limit } });
  });

  $('btn-apply-limit').addEventListener('click', () => {
    const limit = Number($('custom-limit-input').value);
    const modelId = state.activeModelId;
    if (!modelId || !Number.isFinite(limit) || limit < 1000) return;
    savePrefsPatch({ modelLimits: { [modelId]: Math.round(limit) } });
  });

  $('btn-reset-limit').addEventListener('click', () => {
    const modelId = state.activeModelId;
    if (!modelId) return;
    savePrefsPatch({ resetModel: modelId });
  });

  $('btn-apply-bg').addEventListener('click', () => {
    const val = $('bg-image-input').value.trim();
    applyBackgroundImage(val);
    savePrefsPatch({ bgImage: val });
  });

  $('btn-clear-bg').addEventListener('click', () => {
    $('bg-image-input').value = '';
    applyBackgroundImage('');
    savePrefsPatch({ bgImage: '' });
  });

  $('warn-pct-input').addEventListener('change', () => {
    savePrefsPatch({ warnPct: Number($('warn-pct-input').value) });
  });

  $('crit-pct-input').addEventListener('change', () => {
    savePrefsPatch({ critPct: Number($('crit-pct-input').value) });
  });

  $('mini-theme-btn').addEventListener('click', () => {
    const idx = THEMES.indexOf(state.theme);
    const next = THEMES[(idx + 1) % THEMES.length];
    applyTheme(next);
    savePrefsPatch({ theme: next });
  });

  if (IS_MINI) {
    document.body.classList.add('mini-mode');
    $('app').classList.add('hidden');
    $('mini-bar').classList.remove('hidden');
    poll();
    setInterval(poll, POLL_MS);
  } else {
    applyTranslations();
    switchViewScope(state.viewScope);
    setInterval(poll, POLL_MS);
  }
})();
