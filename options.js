// options.js
'use strict';

const PROVIDERS = [
  {
    id: 'groq', name: 'Groq (Recommended)',
    baseUrl: 'https://api.groq.com/openai/v1',
    models: ['llama-3.1-8b-instant', 'llama3-70b-8192', 'mixtral-8x7b-32768'],
    defaultModel: 'llama-3.1-8b-instant',
    keyUrl: 'https://console.groq.com',
    note: 'Free tier, very fast. Best starting point.',
    isGemini: false
  },
  {
    id: 'openrouter', name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: ['meta-llama/llama-3.1-8b-instruct:free', 'mistralai/mistral-7b-instruct:free', 'google/gemma-2-9b-it:free'],
    defaultModel: 'meta-llama/llama-3.1-8b-instruct:free',
    keyUrl: 'https://openrouter.ai',
    note: 'One key, many models. Free models available.',
    isGemini: false
  },
  {
    id: 'gemini', name: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    models: ['gemini-1.5-flash', 'gemini-2.0-flash'],
    defaultModel: 'gemini-1.5-flash',
    keyUrl: 'https://aistudio.google.com',
    note: 'Very generous free tier (1M tokens/day).',
    isGemini: true
  },
  {
    id: 'mistral', name: 'Mistral AI',
    baseUrl: 'https://api.mistral.ai/v1',
    models: ['mistral-small-latest', 'open-mistral-7b'],
    defaultModel: 'mistral-small-latest',
    keyUrl: 'https://console.mistral.ai',
    note: 'Free plan available.',
    isGemini: false
  },
  {
    id: 'together', name: 'Together AI',
    baseUrl: 'https://api.together.xyz/v1',
    models: ['meta-llama/Llama-3-8b-chat-hf', 'mistralai/Mistral-7B-Instruct-v0.2'],
    defaultModel: 'meta-llama/Llama-3-8b-chat-hf',
    keyUrl: 'https://api.together.xyz',
    note: 'Free $5 credit on signup.',
    isGemini: false
  },
  {
    id: 'openai', name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    models: ['gpt-4o-mini', 'gpt-3.5-turbo'],
    defaultModel: 'gpt-4o-mini',
    keyUrl: 'https://platform.openai.com',
    note: 'Paid. Use if you already have a key.',
    isGemini: false
  },
  {
    id: 'custom', name: 'Custom / Self-hosted',
    baseUrl: '',
    models: [],
    defaultModel: '',
    keyUrl: '',
    note: 'Any OpenAI-compatible endpoint (Ollama, LM Studio, etc.)',
    isGemini: false
  }
];

// ── DOM refs ──────────────────────────────────────────────────────────────────
const $  = id => document.getElementById(id);
const providerSelect  = $('provider-select');
const providerNote    = $('provider-note');
const providerLink    = $('provider-link');
const customUrlField  = $('custom-url-field');
const customUrlInput  = $('custom-url');
const apiKeyInput     = $('api-key');
const modelInput      = $('model-input');
const modelChips      = $('model-chips');
const warnSlider      = $('warn-threshold');
const warnVal         = $('warn-val');
const autoSlider      = $('auto-threshold');
const autoVal         = $('auto-val');
const enableAuto      = $('enable-auto');
const enablePulse     = $('enable-pulse');
const saveBtn         = $('save-btn');
const testBtn         = $('test-btn');
const statusMsg       = $('status-msg');

// ── Populate provider dropdown ────────────────────────────────────────────────
PROVIDERS.forEach(p => {
  const opt = document.createElement('option');
  opt.value = p.id;
  opt.textContent = p.name;
  providerSelect.appendChild(opt);
});

// ── Provider change handler ───────────────────────────────────────────────────
providerSelect.addEventListener('change', () => {
  const p = PROVIDERS.find(x => x.id === providerSelect.value);
  if (!p) return;

  providerNote.textContent = p.note;
  providerLink.href = p.keyUrl || '#';
  providerLink.textContent = p.keyUrl ? new URL(p.keyUrl).hostname : 'N/A';

  customUrlField.style.display = p.id === 'custom' ? 'block' : 'none';

  // Update model chips
  modelChips.innerHTML = '';
  p.models.forEach(m => {
    const chip = document.createElement('span');
    chip.className = 'model-chip';
    chip.textContent = m;
    chip.addEventListener('click', () => { modelInput.value = m; });
    modelChips.appendChild(chip);
  });

  // Set default model if field is empty or was a different provider's default
  if (!modelInput.value || PROVIDERS.some(x => x.defaultModel === modelInput.value && x.id !== p.id)) {
    modelInput.value = p.defaultModel;
  }
});

// ── Slider labels ─────────────────────────────────────────────────────────────
warnSlider.addEventListener('input', () => { warnVal.textContent = `${warnSlider.value}%`; });
autoSlider.addEventListener('input', () => { autoVal.textContent = `${autoSlider.value}%`; });

// ── Load saved settings ───────────────────────────────────────────────────────
chrome.storage.sync.get([
  'apiProvider', 'apiKey', 'apiBaseUrl', 'apiModel',
  'autoHandoffThreshold', 'manualThresholdWarning',
  'enableAutoHandoff', 'enableWarningPulse'
], (s) => {
  if (s.apiProvider) {
    providerSelect.value = s.apiProvider;
    providerSelect.dispatchEvent(new Event('change'));
  } else {
    providerSelect.dispatchEvent(new Event('change')); // trigger defaults
  }
  if (s.apiKey)    apiKeyInput.value = s.apiKey;
  if (s.apiBaseUrl) customUrlInput.value = s.apiBaseUrl;
  if (s.apiModel)  modelInput.value = s.apiModel;
  if (s.autoHandoffThreshold != null) {
    autoSlider.value = s.autoHandoffThreshold;
    autoVal.textContent = `${s.autoHandoffThreshold}%`;
  }
  if (s.manualThresholdWarning != null) {
    warnSlider.value = s.manualThresholdWarning;
    warnVal.textContent = `${s.manualThresholdWarning}%`;
  }
  if (s.enableAutoHandoff != null)  enableAuto.checked  = s.enableAutoHandoff;
  if (s.enableWarningPulse != null) enablePulse.checked = s.enableWarningPulse;
});

// ── Save ──────────────────────────────────────────────────────────────────────
saveBtn.addEventListener('click', () => {
  const settings = {
    apiProvider:            providerSelect.value,
    apiKey:                 apiKeyInput.value.trim(),
    apiBaseUrl:             customUrlInput.value.trim(),
    apiModel:               modelInput.value.trim(),
    autoHandoffThreshold:   Number(autoSlider.value),
    manualThresholdWarning: Number(warnSlider.value),
    enableAutoHandoff:      enableAuto.checked,
    enableWarningPulse:     enablePulse.checked
  };

  saveBtn.textContent = 'Saving…';
  saveBtn.disabled = true;

  chrome.storage.sync.set(settings, () => {
    saveBtn.textContent = 'Save Settings';
    saveBtn.disabled = false;
    showStatus('✓ Settings saved!', 'ok');
    setTimeout(() => showStatus('', ''), 3000);
  });
});

// ── Test API Key ──────────────────────────────────────────────────────────────
testBtn.addEventListener('click', async () => {
  const provider = PROVIDERS.find(p => p.id === providerSelect.value);
  const key = apiKeyInput.value.trim();
  const model = modelInput.value.trim() || provider?.defaultModel;
  const baseUrl = providerSelect.value === 'custom'
    ? customUrlInput.value.trim()
    : provider?.baseUrl;

  if (!key) { showStatus('Enter an API key first.', 'err'); return; }
  if (!baseUrl) { showStatus('Enter a base URL for custom provider.', 'err'); return; }

  testBtn.disabled = true;
  testBtn.textContent = 'Testing…';
  showStatus('', '');

  try {
    let ok = false;

    if (provider?.isGemini) {
      const url = `${baseUrl}/models/${model}:generateContent?key=${key}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: 'Say "ok"' }] }] })
      });
      ok = res.ok;
      if (!ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e?.error?.message || `Status ${res.status}`);
      }
    } else {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${key}`
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Say "ok"' }],
          max_tokens: 10
        })
      });
      ok = res.ok;
      if (!ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e?.error?.message || `Status ${res.status}`);
      }
    }

    showStatus('✓ API key works!', 'ok');
  } catch (err) {
    showStatus(`✗ ${err.message}`, 'err');
  } finally {
    testBtn.disabled = false;
    testBtn.textContent = 'Test API Key';
  }
});

// ── Helpers ───────────────────────────────────────────────────────────────────
function showStatus(msg, type) {
  statusMsg.textContent = msg;
  statusMsg.className = type;
  statusMsg.style.display = msg ? 'block' : 'none';
}
