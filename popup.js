// popup.js
'use strict';

const $ = id => document.getElementById(id);

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isClaude = tab?.url?.includes('claude.ai');

  if (!isClaude) {
    $('main-content').style.display = 'none';
    $('not-claude').style.display = 'block';
    return;
  }

  // Try to get live usage data from storage (set by content script polling)
  chrome.storage.session?.get?.(['lastUsage'], (s) => {
    const u = s?.lastUsage;
    if (u?.five_hour) {
      $('usage-pct').textContent = `${u.five_hour.utilization.toFixed(1)}%`;
      const diff = new Date(u.five_hour.resets_at) - Date.now();
      if (diff > 0) {
        const h = Math.floor(diff / 3600000);
        const m = Math.floor((diff % 3600000) / 60000);
        $('reset-time').textContent = h > 0 ? `${h}h ${m}m` : `${m}m`;
      }
    }
  });

  $('generate-btn').addEventListener('click', () => {
    $('generate-btn').disabled = true;
    $('status').textContent = 'Generating…';

    chrome.tabs.sendMessage(tab.id, { action: 'triggerHandoff', target: 'content' }, (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        $('status').textContent = 'Could not reach the page. Refresh Claude.ai and try again.';
        $('generate-btn').disabled = false;
      } else {
        $('status').textContent = 'Done! Check your downloads.';
        setTimeout(() => window.close(), 1500);
      }
    });
  });

  $('settings-btn').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });
}

init();
