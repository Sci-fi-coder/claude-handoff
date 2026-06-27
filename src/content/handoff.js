(() => {
  'use strict';

  const CC = (globalThis.ClaudeCounter = globalThis.ClaudeCounter || {});
  CC.handoff = {};

  // ── State ─────────────────────────────────────────────────────────────────────
  let _conversationData  = null;
  let _usageData         = null;
  let _autoFiredForReset = null;
  let _autoCancelTimer   = null;
  let _buttonInjected    = false;

  CC.handoff.setConversationData = (data) => {
    _conversationData = data;
    console.log('[Claude Handoff] Conversation stored:',
      (data?.chat_messages || data?.messages || []).length, 'messages');
  };
  CC.handoff.setUsageData = (data) => {
    _usageData = data;
    console.log('[Claude Handoff] Usage stored:', data?.five_hour?.utilization?.toFixed(1) + '%');
  };

  // ── Bridge listeners + active usage fetch ─────────────────────────────────────
  function _attachBridgeListeners() {
    if (!CC.bridge?.on) { setTimeout(_attachBridgeListeners, 100); return; }

    CC.bridge.on('cc:conversation', (payload) => {
      const data = payload?.data || payload;
      if (data) CC.handoff.setConversationData(data);
    });

    // SSE stream fires this after each Claude response
    CC.bridge.on('cc:message_limit', (raw) => {
      if (!raw?.windows) return;
      const w = raw.windows['5h'];
      if (!w || typeof w.utilization !== 'number') return;
      const utilization = Math.max(0, Math.min(100, w.utilization * 100));
      const resets_at   = typeof w.resets_at === 'number'
        ? new Date(w.resets_at * 1000).toISOString() : null;
      CC.handoff.setUsageData({ five_hour: { utilization, resets_at } });
      CC.handoff.checkAutoTrigger(utilization, resets_at);
    });

    // Usage endpoint fires on page load
    CC.bridge.on('cc:usage', (raw) => {
      if (!raw?.five_hour) return;
      CC.handoff.setUsageData(raw);
      CC.handoff.checkAutoTrigger(raw.five_hour.utilization, raw.five_hour.resets_at);
    });

    console.log('[Claude Handoff] Bridge listeners attached');

    // Also proactively request usage — don't wait for an event
    _requestUsageNow();
  }

  function _getOrgIdFromCookie() {
    try {
      return document.cookie
        .split('; ')
        .find(row => row.startsWith('lastActiveOrg='))
        ?.split('=')[1] || null;
    } catch { return null; }
  }

  async function _requestUsageNow() {
    // Wait for CC's main.js to boot fully
    await new Promise(r => setTimeout(r, 2000));
    try {
      const orgId = _getOrgIdFromCookie();
      if (!orgId) {
        console.warn('[Claude Handoff] No orgId in cookie — usage will arrive via SSE events only');
        return;
      }
      const raw = await CC.bridge.requestUsage(orgId);
      if (!raw) return;
      // Parse same format as CC main.js parseUsageFromUsageEndpoint
      const norm = (w, hours) => {
        if (!w || typeof w.utilization !== 'number' || !Number.isFinite(w.utilization)) return null;
        return {
          utilization:  Math.max(0, Math.min(100, w.utilization)),
          resets_at:    typeof w.resets_at === 'string' ? w.resets_at : null,
          window_hours: hours
        };
      };
      const five_hour = norm(raw.five_hour, 5);
      const seven_day = norm(raw.seven_day, 168);
      if (five_hour) {
        CC.handoff.setUsageData({ five_hour, seven_day });
        console.log('[Claude Handoff] Usage fetched proactively:', five_hour.utilization.toFixed(1) + '%');
      }
    } catch (e) {
      console.warn('[Claude Handoff] Proactive usage fetch failed:', e.message);
    }
  }

  _attachBridgeListeners();

  // ── Inject button next to CC's usage line ─────────────────────────────────────
  function injectButton() {
    if (_buttonInjected && document.getElementById('ch-handoff-btn')) return;
    _buttonInjected = false;

    const usageLine = document.querySelector('.cc-usageRow');
    if (!usageLine) return;
    if (document.getElementById('ch-handoff-btn')) { _buttonInjected = true; return; }

    const btn = document.createElement('button');
    btn.id          = 'ch-handoff-btn';
    btn.title       = 'Generate Markdown handoff summary';
    btn.textContent = '📄 Save Handoff';
    btn.addEventListener('click', () => CC.handoff.generate({ auto: false }));

    const settingsBtn = document.createElement('button');
    settingsBtn.id          = 'ch-settings-btn';
    settingsBtn.title       = 'Claude Handoff settings';
    settingsBtn.textContent = '⚙';
    settingsBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ action: 'openOptions' });
    });

    const wrap = document.createElement('div');
    wrap.id = 'ch-btn-wrap';
    wrap.appendChild(btn);
    wrap.appendChild(settingsBtn);
    usageLine.after(wrap);

    _buttonInjected = true;
    console.log('[Claude Handoff] Button injected');
  }

  new MutationObserver(injectButton).observe(document.body, { childList: true, subtree: true });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectButton);
  } else {
    injectButton();
  }

  // ── Auto-trigger ──────────────────────────────────────────────────────────────
  CC.handoff.checkAutoTrigger = (utilization, resetAt) => {
    chrome.storage.sync.get(['enableAutoHandoff', 'autoHandoffThreshold'], (s) => {
      if (!s.enableAutoHandoff) return;
      const threshold = s.autoHandoffThreshold ?? 90;
      if (utilization < threshold) return;
      if (_autoFiredForReset === resetAt) return;
      _autoFiredForReset = resetAt;
      _showAutoToast();
    });
  };

  function _showAutoToast() {
    document.getElementById('ch-auto-toast')?.remove();
    let seconds = 5;
    const toast = document.createElement('div');
    toast.id = 'ch-auto-toast';
    toast.innerHTML = `
      <span>Session limit approaching — generating handoff in
        <strong id="ch-toast-count">5s</strong>
      </span>
      <button id="ch-toast-cancel">Cancel</button>
    `;
    document.body.appendChild(toast);

    _autoCancelTimer = setInterval(() => {
      seconds--;
      const el = document.getElementById('ch-toast-count');
      if (el) el.textContent = `${seconds}s`;
      if (seconds <= 0) {
        clearInterval(_autoCancelTimer);
        toast.remove();
        CC.handoff.generate({ auto: true });
      }
    }, 1000);

    document.getElementById('ch-toast-cancel')?.addEventListener('click', () => {
      clearInterval(_autoCancelTimer);
      toast.remove();
      _autoFiredForReset = null;
    });
  }

  // ── Generate ──────────────────────────────────────────────────────────────────
  CC.handoff.generate = async ({ auto = false } = {}) => {
    _setButtonLoading(true);
    _showToast('Reading conversation…', 'loading');

    try {
      let messages = [];
      let title    = document.title.replace(/\s*[-–]\s*Claude.*$/i, '').trim() || 'Untitled Chat';
      let model    = 'Unknown';

      if (_conversationData) {
        messages = _extractFromBridge(_conversationData);
        title    = _conversationData.name || _conversationData.title || title;
        model    = _conversationData.model || 'Unknown';
      }

      if (messages.length === 0) {
        console.log('[Claude Handoff] Bridge empty, scraping DOM');
        messages = _scrapeDOM();
      }

      if (messages.length === 0) {
        _showToast('⚠ No messages found. Try scrolling up to load the full conversation first.', 'error');
        return;
      }

      const usagePct   = _usageData?.five_hour?.utilization ?? null;
      const resetsAt   = _usageData?.five_hour?.resets_at   ?? null;
      const tokenCount = Math.round(messages.reduce((s, m) => s + m.text.length, 0) / 4);

      const settings = await _getSettings();
      if (!settings.apiKey) {
        _showToast('⚠ No API key set. Click ⚙ to open settings.', 'error');
        return;
      }

      _showToast('Summarizing with AI…', 'loading');
      const prompt  = _buildPrompt(messages, title, model, usagePct, resetsAt, tokenCount);
      const summary = await _callLLM(prompt, settings);
      const md      = _buildMarkdown(summary, title, model, usagePct, resetsAt, tokenCount, messages.length);

      _download(md, title);
      _showToast('✓ Handoff saved to Downloads!', 'success');

    } catch (err) {
      console.error('[Claude Handoff] Error:', err);
      _showToast(`⚠ ${err.message}`, 'error');
    } finally {
      _setButtonLoading(false);
    }
  };

  // ── Extract from bridge ───────────────────────────────────────────────────────
  function _extractFromBridge(data) {
    const raw = data.chat_messages || data.messages || [];
    return raw
      .filter(m => m.sender !== 'system')
      .map(m => {
        const role = m.sender === 'human' ? 'User' : 'Claude';
        let text = '';
        if (typeof m.content === 'string') {
          text = m.content;
        } else if (Array.isArray(m.content)) {
          text = m.content.filter(b => b.type === 'text').map(b => b.text || '').join('\n');
        }
        return { role, text: text.trim() };
      })
      .filter(m => m.text.length > 0);
  }

  // ── DOM scrape fallback ───────────────────────────────────────────────────────
  function _scrapeDOM() {
    const results = [];
    const humanEls = document.querySelectorAll('[data-testid="human-turn-text"], [data-testid="human-turn"]');
    const aiEls    = document.querySelectorAll('[data-testid="ai-response"], [data-testid="assistant-turn"]');

    if (humanEls.length > 0 || aiEls.length > 0) {
      const all = [];
      humanEls.forEach(el => all.push({ el, role: 'User' }));
      aiEls.forEach(el => all.push({ el, role: 'Claude' }));
      all.sort((a, b) => a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      all.forEach(({ el, role }) => {
        const text = el.innerText.trim();
        if (text) results.push({ role, text });
      });
      return results;
    }

    document.querySelectorAll('[class*="turn"], [class*="message"]').forEach(el => {
      if (el.querySelector('[class*="turn"]')) return;
      const text = el.innerText.trim();
      if (text.length < 20) return;
      const cls  = el.className.toLowerCase();
      const role = (cls.includes('human') || cls.includes('user')) ? 'User' : 'Claude';
      results.push({ role, text });
    });
    return results;
  }

  // ── Prompt ────────────────────────────────────────────────────────────────────
  function _buildPrompt(messages, title, model, usagePct, resetsAt, tokenCount) {
    const MAX        = 60;
    const trimmed    = messages.length > MAX ? messages.slice(-MAX) : messages;
    const wasTrimmed = messages.length > MAX;
    const convo      = trimmed.map(m => `[${m.role}]: ${m.text}`).join('\n\n---\n\n');

    return `You are a technical assistant generating a structured session handoff summary.
The user is approaching their Claude.ai session limit and needs to resume in a new session.

STRICT RULES:
- Base EVERYTHING only on the actual conversation below. Do not invent or hallucinate.
- Preserve exact variable names, file paths, error messages, function names.
- For "Current Status → Done": list what was actually ACCOMPLISHED in this conversation, even if imperfect or iterative. Do NOT write "None" unless literally nothing happened.
- For "Most Important Artifact": ONLY real code or commands that appeared in the conversation — a function, script, config, shell command, or API call. NEVER reproduce a summary, template, format description, or anything resembling a handoff document. NEVER copy from the OUTPUT FORMAT section below. If zero real code or commands exist, write exactly: None
- For "Resume Prompt": write 2-3 sentences AS THE USER speaking to a new Claude session. Start with "I'm working on..." or "I was building...". Name the project, state exactly where it was left off, what to do next. Do NOT narrate. Do NOT say "here is the handoff file".
- Keep total output under 900 words.
- Output ONLY the sections below — no preamble, no markdown fences around the whole output.

OUTPUT FORMAT:

## What We're Working On
[1-2 sentences: the specific project and core task]

## Current Status
**Done**: [specific things accomplished, even if iterative or partial — infer from conversation]
**Pending**: [what was left unfinished or interrupted]

## Key Decisions & Outputs
[Bullet list: decisions made, approaches chosen, things rejected and why]

## Critical Context to Carry Forward
[Constraints, preferences, known bugs, environment facts — be specific]

## Most Important Artifact
[Real code/command from the conversation in a fenced block with language tag. NOT a summary or template. Write "None" if no real code exists.]

## Open Questions
[Unresolved questions or blockers, or "None"]

## Resume Prompt
[2-3 sentences written AS THE USER, starting with "I'm working on..." or "I was building..." — paste-ready for a new Claude session]

${wasTrimmed ? `NOTE: Conversation was long — showing last ${MAX} messages only.\n\n` : ''}CONVERSATION:

${convo}`
  }

  // ── LLM call ──────────────────────────────────────────────────────────────────
  async function _callLLM(prompt, settings) {
    const URLS = {
      groq:       'https://api.groq.com/openai/v1',
      openrouter: 'https://openrouter.ai/api/v1',
      mistral:    'https://api.mistral.ai/v1',
      together:   'https://api.together.xyz/v1',
      openai:     'https://api.openai.com/v1',
    };
    const DEFAULTS = {
      groq:       'llama-3.1-8b-instant',
      openrouter: 'meta-llama/llama-3.1-8b-instruct:free',
      mistral:    'mistral-small-latest',
      together:   'meta-llama/Llama-3-8b-chat-hf',
      openai:     'gpt-4o-mini',
    };

    const provider = settings.apiProvider || 'groq';
    const baseUrl  = settings.apiBaseUrl  || URLS[provider]     || URLS.groq;
    const model    = settings.apiModel    || DEFAULTS[provider] || DEFAULTS.groq;

    if (provider === 'gemini') {
      const base  = settings.apiBaseUrl || 'https://generativelanguage.googleapis.com/v1beta';
      const gModel = settings.apiModel  || 'gemini-1.5-flash';
      const res = await fetch(`${base}/models/${gModel}:generateContent?key=${settings.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1200, temperature: 0.2 }
        })
      });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e?.error?.message || `Gemini ${res.status}`); }
      const d = await res.json();
      return d.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    }

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${settings.apiKey}`,
        ...(provider === 'openrouter' && { 'HTTP-Referer': 'https://github.com/saksham/claude-handoff', 'X-Title': 'Claude Handoff' })
      },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: 1200, temperature: 0.2 })
    });

    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e?.error?.message || `API error ${res.status}`);
    }
    const d = await res.json();
    return d.choices?.[0]?.message?.content?.trim() || '';
  }

  // ── Build final markdown ──────────────────────────────────────────────────────
  function _buildMarkdown(llmContent, title, model, usagePct, resetsAt, tokenCount, msgCount) {
    const now     = new Date();
    const dateStr = now.toISOString().slice(0, 16).replace('T', ' ');
    const usage   = usagePct != null ? `${usagePct.toFixed(1)}%` : 'Unknown';
    let reset = 'Unknown';
    if (resetsAt) {
      const diff = new Date(resetsAt) - now;
      if (diff > 0) {
        const h = Math.floor(diff / 3600000);
        const m = Math.floor((diff % 3600000) / 60000);
        reset = h > 0 ? `${h}h ${m}m` : `${m}m`;
      } else { reset = 'Resetting soon'; }
    }
    return `# Handoff Summary — ${title}

**Date**: ${dateStr}
**Model**: ${model}
**Session Usage**: ${usage} · Resets in ${reset}
**Messages**: ${msgCount} · **~Tokens**: ~${tokenCount.toLocaleString()} / 200,000

---

${llmContent}

---

*Generated by [Claude Handoff](https://github.com/saksham/claude-handoff) · ${dateStr}*
`;
  }

  // ── Download ──────────────────────────────────────────────────────────────────
  function _download(content, title) {
    const date = new Date().toISOString().slice(0, 10);
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
    const a    = Object.assign(document.createElement('a'), {
      href:     URL.createObjectURL(new Blob([content], { type: 'text/markdown' })),
      download: `${date}_${slug || 'chat'}-handoff.md`
    });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ── UI helpers ────────────────────────────────────────────────────────────────
  function _setButtonLoading(on) {
    const btn = document.getElementById('ch-handoff-btn');
    if (!btn) return;
    btn.disabled    = on;
    btn.textContent = on ? '⏳ Generating…' : '📄 Save Handoff';
  }

  function _showToast(msg, type) {
    let t = document.getElementById('ch-toast');
    if (!t) { t = document.createElement('div'); t.id = 'ch-toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.className   = `ch-toast--${type}`;
    if (type !== 'loading') setTimeout(() => { t.textContent = ''; t.className = ''; }, 3500);
  }

  function _getSettings() {
    return new Promise(resolve => chrome.storage.sync.get(
      ['apiProvider', 'apiKey', 'apiBaseUrl', 'apiModel', 'autoHandoffThreshold', 'enableAutoHandoff'],
      resolve
    ));
  }

})();
