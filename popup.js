const PRESETS = [
  { id: 'pokemon_raichu_alolan_anim', name: 'Alolan Raichu', file: 'assets/cursors/alolan_raichu_anim.gif', x: 30, y: 30 },
  { id: 'pokemon_raichu_alolan_anim_shiny', name: 'Shiny Alolan Raichu', file: 'assets/cursors/alolan_raichu_anim_shiny.gif', x: 30, y: 30 },
  { id: 'pokemon_raichu_anim', name: 'Animated Raichu', file: 'assets/cursors/raichu_anim.gif', x: 24, y: 16 },
  { id: 'pokemon_raichu_anim_shiny', name: 'Shiny Raichu', file: 'assets/cursors/raichu_anim_shiny.gif', x: 24, y: 16 },
  { id: 'pokemon_pikachu_anim', name: 'Animated Pikachu', file: 'assets/cursors/pikachu_anim.gif', x: 18, y: 18 },
  { id: 'pokemon_gengar_anim', name: 'Animated Gengar', file: 'assets/cursors/gengar_anim.gif', x: 20, y: 20 },
  { id: 'pokemon_pokeball', name: 'Pokéball', file: 'assets/cursors/pokemon_pokeball.svg', x: 24, y: 24 }
];

const DEFAULT_STATE = {
  enabled: true,
  activePresetId: 'pokemon_raichu_alolan_anim',
  trail: { enabled: true, style: 'cybersparks', length: 15, density: 2, size: 3 },
  audio: { enabled: true, preset: 'bubble', volume: 40 },
  blacklistedDomains: []
};

let state = { ...DEFAULT_STATE };
let currentDomainName = '';

document.addEventListener('DOMContentLoaded', async () => {
  await loadState();
  initNavigation();
  initPresetsGrid();
  initTrailControls();
  initAudioControls();
  initSiteControls();
  initSandboxStage();
  applyStateToUI();
});

async function loadState() {
  return new Promise((resolve) => {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get(['aether_state'], (result) => {
        if (result && result.aether_state) {
          state = { ...DEFAULT_STATE, ...result.aether_state };
        }
        resolve();
      });
    } else {
      const local = localStorage.getItem('aether_state');
      if (local) state = JSON.parse(local);
      resolve();
    }
  });
}

function saveState() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.set({ aether_state: state });
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach((tab) => {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, { type: 'AETHER_UPDATE_STATE', state }).catch(() => {});
        }
      });
    });
  } else {
    localStorage.setItem('aether_state', JSON.stringify(state));
  }
  updateSandboxCursor();
}

function initNavigation() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const pages = document.querySelectorAll('.tab-page');

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      pages.forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const targetPage = document.getElementById(`tab-${btn.dataset.tab}`);
      if (targetPage) targetPage.classList.add('active');
    });
  });

  const masterToggle = document.getElementById('masterToggle');
  masterToggle.addEventListener('change', (e) => {
    state.enabled = e.target.checked;
    saveState();
  });
}

function initPresetsGrid() {
  const grid = document.getElementById('presetGrid');
  grid.innerHTML = '';

  PRESETS.forEach(preset => {
    const card = document.createElement('div');
    card.className = `preset-card ${state.activePresetId === preset.id ? 'active' : ''}`;
    
    card.innerHTML = `
      <div class="preset-img-wrapper">
        <img src="${preset.file}" alt="${preset.name}">
      </div>
      <span class="preset-name">${preset.name}</span>
    `;

    card.addEventListener('click', () => {
      state.activePresetId = preset.id;
      document.querySelectorAll('.preset-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      saveState();
    });

    grid.appendChild(card);
  });
}

function initTrailControls() {
  const trailToggle = document.getElementById('trailToggle');
  const styleSelect = document.getElementById('trailStyle');
  const lengthSlider = document.getElementById('trailLength');
  const densitySlider = document.getElementById('trailDensity');
  const sizeSlider = document.getElementById('particleSize');

  trailToggle.addEventListener('change', (e) => { state.trail.enabled = e.target.checked; saveState(); });
  styleSelect.addEventListener('change', (e) => { state.trail.style = e.target.value; saveState(); });
  lengthSlider.addEventListener('input', (e) => {
    state.trail.length = parseInt(e.target.value);
    document.getElementById('trailLengthVal').textContent = `${e.target.value} frames`;
    saveState();
  });
  densitySlider.addEventListener('input', (e) => {
    state.trail.density = parseInt(e.target.value);
    const labels = ['Sparse', 'Low', 'Medium', 'High', 'Ultra'];
    document.getElementById('trailDensityVal').textContent = labels[e.target.value - 1];
    saveState();
  });
  sizeSlider.addEventListener('input', (e) => {
    state.trail.size = parseInt(e.target.value);
    document.getElementById('particleSizeVal').textContent = `${e.target.value}px`;
    saveState();
  });
}

function initAudioControls() {
  const audioToggle = document.getElementById('audioToggle');
  const soundSelect = document.getElementById('soundPreset');
  const volumeSlider = document.getElementById('audioVolume');

  audioToggle.addEventListener('change', (e) => { state.audio.enabled = e.target.checked; saveState(); });
  soundSelect.addEventListener('change', (e) => { state.audio.preset = e.target.value; saveState(); });
  volumeSlider.addEventListener('input', (e) => {
    state.audio.volume = parseInt(e.target.value);
    document.getElementById('audioVolumeVal').textContent = `${e.target.value}%`;
    saveState();
  });
}

function initSiteControls() {
  const domainEl = document.getElementById('currentDomain');
  const toggleBtn = document.getElementById('toggleDomainBtn');

  if (typeof chrome !== 'undefined' && chrome.tabs) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0] && tabs[0].url) {
        try {
          const url = new URL(tabs[0].url);
          currentDomainName = url.hostname;
          domainEl.textContent = currentDomainName;
          updateDomainButton();
        } catch {
          domainEl.textContent = 'System Page';
          toggleBtn.disabled = true;
        }
      }
    });
  } else {
    currentDomainName = 'localhost';
    domainEl.textContent = 'localhost';
    updateDomainButton();
  }

  toggleBtn.addEventListener('click', () => {
    if (!currentDomainName) return;
    const index = state.blacklistedDomains.indexOf(currentDomainName);
    if (index > -1) {
      state.blacklistedDomains.splice(index, 1);
    } else {
      state.blacklistedDomains.push(currentDomainName);
    }
    saveState();
    updateDomainButton();
  });
}

function updateDomainButton() {
  const toggleBtn = document.getElementById('toggleDomainBtn');
  const isBlacklisted = state.blacklistedDomains.includes(currentDomainName);

  if (isBlacklisted) {
    toggleBtn.textContent = 'Enable On This Site';
    toggleBtn.style.background = '#f0fdf4';
    toggleBtn.style.borderColor = '#bbf7d0';
    toggleBtn.style.color = '#16a34a';
  } else {
    toggleBtn.textContent = 'Blacklist Domain';
    toggleBtn.style.background = '#fef2f2';
    toggleBtn.style.borderColor = '#fecaca';
    toggleBtn.style.color = 'var(--accent-red)';
  }
}

function initSandboxStage() {
  const sandbox = document.getElementById('sandboxStage');
  const hoverBtn = document.getElementById('testHoverBtn');
  const clickBtn = document.getElementById('testClickBtn');

  sandbox.addEventListener('mousedown', () => {
    if (sandbox.follower && state.activePresetId.startsWith('pokemon')) {
      sandbox.follower.dataset.originalSrc = sandbox.follower.src;
      sandbox.follower.src = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0OCIgaGVpZ2h0PSI0OCIgdmlld0JveD0iMCAwIDQ4IDQ4Ij4KICA8Y2lyY2xlIGN4PSIyNCIgY3k9IjI0IiByPSIyMCIgZmlsbD0iI2ZmZmZmZiIgc3Ryb2tlPSIjMWQzNTU3IiBzdHJva2Utd2lkdGg9IjMiLz4KICA8cGF0aCBkPSJNIDQgMjQgQSAyMCAyMCAwIDAgMSA0NCAyNCBaIiBmaWxsPSIjZTYzOTQ2Ii8+CiAgPGxpbmUgeDE9IjQiIHkxPSIyNCIgeDI9IjQ0IiB5Mj0iMjQiIHN0cm9rZT0iIzFkMzU1NyIgc3Ryb2tlLXdpZHRoPSI0Ii8+CiAgPGNpcmNsZSBjeD0iMjQiIGN5PSIyNCIgcj0iNiIgZmlsbD0iI2ZmZmZmZiIgc3Ryb2tlPSIjMWQzNTU3IiBzdHJva2Utd2lkdGg9IjMiLz4KICA8Y2lyY2xlIGN4PSIyNCIgY3k9IjI0IiByPSIzIiBmaWxsPSIjZmZmZmZmIiBzdHJva2U9IiMxZDM1NTciIHN0cm9rZS13aWR0aD0iMSIvPgo8L3N2Zz4K';
      sandbox.follower.style.transform += ' scale(0.9)';
    }
  });

  sandbox.addEventListener('mouseup', () => {
    if (sandbox.follower && sandbox.follower.dataset.originalSrc) {
      sandbox.follower.src = sandbox.follower.dataset.originalSrc;
      sandbox.follower.dataset.originalSrc = '';
      sandbox.follower.style.transform = sandbox.follower.style.transform.replace(' scale(0.9)', '');
    }
  });

  sandbox.addEventListener('mouseleave', () => {
    if (sandbox.follower && sandbox.follower.dataset.originalSrc) {
      sandbox.follower.src = sandbox.follower.dataset.originalSrc;
      sandbox.follower.dataset.originalSrc = '';
      sandbox.follower.style.transform = sandbox.follower.style.transform.replace(' scale(0.9)', '');
    }
  });

  clickBtn.addEventListener('click', () => {
    if (state.audio.enabled) playTestAudio(state.audio.preset, state.audio.volume);
  });

  hoverBtn.addEventListener('mouseenter', () => {
    if (state.audio.enabled) playTestAudio('bubble', state.audio.volume / 2);
  });
}

function updateSandboxCursor() {
  const sandbox = document.getElementById('sandboxStage');
  if (!state.enabled) {
    sandbox.style.cursor = 'default';
    if (sandbox.follower) sandbox.follower.style.display = 'none';
    return;
  }

  const preset = PRESETS.find(p => p.id === state.activePresetId) || PRESETS[0];
  const cursorUrl = preset.file;
  const x = preset.x;
  const y = preset.y;

  if (!sandbox.follower) {
    sandbox.follower = document.createElement('img');
    sandbox.follower.style.position = 'absolute';
    sandbox.follower.style.pointerEvents = 'none';
    sandbox.follower.style.zIndex = '9999';
    sandbox.follower.style.width = '42px';
    sandbox.follower.style.height = '42px';
    sandbox.follower.style.objectFit = 'contain';
    sandbox.appendChild(sandbox.follower);

    let prevX = 0;
    sandbox.addEventListener('mousemove', (e) => {
      const rect = sandbox.getBoundingClientRect();
      const cx = e.clientX - rect.left - sandbox.followerHotspot.x;
      const cy = e.clientY - rect.top - sandbox.followerHotspot.y;
      
      const dx = e.clientX - prevX;
      prevX = e.clientX;
      
      sandbox.follower.style.left = `${cx}px`;
      sandbox.follower.style.top = `${cy}px`;
      
      const targetRotation = Math.max(-35, Math.min(35, dx * 1.5));
      sandbox.follower.style.transform = `rotate(${targetRotation}deg)`;
      sandbox.follower.style.transition = 'transform 0.1s cubic-bezier(0.2, 0.8, 0.2, 1)';
    });
    
    sandbox.addEventListener('mouseenter', () => {
      if (state.enabled) sandbox.follower.style.display = 'block';
    });
    sandbox.addEventListener('mouseleave', () => {
      sandbox.follower.style.display = 'none';
    });
  }

  sandbox.follower.src = cursorUrl;
  sandbox.followerHotspot = { x, y };
  sandbox.follower.style.display = 'none';

  sandbox.style.cursor = 'none';
}

function playTestAudio(type, volume) {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const vol = (volume / 100) * 0.3;
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

    if (type === 'mechanical') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.05);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(500, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(900, ctx.currentTime + 0.08);
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {}
}

function applyStateToUI() {
  document.getElementById('masterToggle').checked = state.enabled;
  document.getElementById('trailToggle').checked = state.trail.enabled;
  document.getElementById('trailStyle').value = state.trail.style;
  document.getElementById('trailLength').value = state.trail.length;
  document.getElementById('trailDensity').value = state.trail.density;
  document.getElementById('particleSize').value = state.trail.size;

  document.getElementById('audioToggle').checked = state.audio.enabled;
  document.getElementById('soundPreset').value = state.audio.preset;
  document.getElementById('audioVolume').value = state.audio.volume;

  initPresetsGrid();
  updateSandboxCursor();
}

