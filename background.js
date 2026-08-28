// AetherCursor Background Service Worker (Manifest V3) - Pokemon Edition

const DEFAULT_STATE = {
  enabled: true,
  activePresetId: 'pokemon_raichu_alolan_anim',
  trail: { enabled: true, style: 'cybersparks', length: 15, density: 2, size: 3 },
  audio: { enabled: true, preset: 'bubble', volume: 40 },
  blacklistedDomains: []
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(['aether_state'], (result) => {
    if (!result || !result.aether_state) {
      chrome.storage.sync.set({ aether_state: DEFAULT_STATE });
    }
  });

  chrome.contextMenus.create({
    id: 'aether_toggle_domain',
    title: 'AetherCursor: Toggle domain state',
    contexts: ['page']
  });

  updateBadge(true);
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'aether_toggle_domain' && tab && tab.url) {
    try {
      const url = new URL(tab.url);
      const domain = url.hostname;

      chrome.storage.sync.get(['aether_state'], (result) => {
        const state = result.aether_state || { ...DEFAULT_STATE };
        const index = state.blacklistedDomains.indexOf(domain);

        if (index > -1) {
          state.blacklistedDomains.splice(index, 1);
        } else {
          state.blacklistedDomains.push(domain);
        }

        chrome.storage.sync.set({ aether_state: state });
      });
    } catch {}
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.aether_state) {
    const newState = changes.aether_state.newValue;
    updateBadge(newState.enabled);
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'FETCH_IMAGE_BASE64') {
    fetch(request.url)
      .then(r => r.blob())
      .then(blob => {
        const reader = new FileReader();
        reader.onload = () => sendResponse({ dataUrl: reader.result });
        reader.onerror = () => sendResponse({ error: 'Failed to read blob' });
        reader.readAsDataURL(blob);
      })
      .catch(err => sendResponse({ error: err.toString() }));
    return true;
  }
});

function updateBadge(enabled) {
  if (enabled) {
    chrome.action.setBadgeText({ text: 'ON' });
    chrome.action.setBadgeBackgroundColor({ color: '#00f3ff' });
  } else {
    chrome.action.setBadgeText({ text: 'OFF' });
    chrome.action.setBadgeBackgroundColor({ color: '#ff007f' });
  }
}

