// background.js — Service Worker

const DEFAULT_SETTINGS = {
  apiProvider:            'groq',
  apiKey:                 '',
  apiBaseUrl:             '',
  apiModel:               '',
  autoHandoffThreshold:   90,
  manualThresholdWarning: 75,
  enableAutoHandoff:      true,
  enableWarningPulse:     true
};

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') {
    chrome.storage.sync.get(DEFAULT_SETTINGS, (stored) => {
      const toSet = {};
      for (const [key, val] of Object.entries(DEFAULT_SETTINGS)) {
        if (stored[key] === undefined) toSet[key] = val;
      }
      if (Object.keys(toSet).length > 0) chrome.storage.sync.set(toSet);
    });
    chrome.runtime.openOptionsPage();
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Settings button in content script sends this
  if (message.action === 'openOptions') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return;
  }

  // Relay popup → content script
  if (message.target === 'content') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (!tab?.id || !tab.url?.includes('claude.ai')) {
        sendResponse({ error: 'No active Claude tab' });
        return;
      }
      chrome.tabs.sendMessage(tab.id, message, (response) => {
        sendResponse(response || { ok: true });
      });
    });
    return true;
  }
});
