// AetherCursor Content Script - Universal Web Execution & Physics Engine

(function () {
  if (window.__AETHER_CURSOR_INJECTED__) return;
  window.__AETHER_CURSOR_INJECTED__ = true;

  // Preset Mapping (Using exact user uploaded Alolan Raichu image)
  const PRESET_MAP = {
    pokemon_raichu_alolan_anim: { file: 'assets/cursors/alolan_raichu_anim.gif', x: 30, y: 30 },
    pokemon_raichu_alolan_anim_shiny: { file: 'assets/cursors/alolan_raichu_anim_shiny.gif', x: 30, y: 30 },
    pokemon_raichu_anim: { file: 'assets/cursors/raichu_anim.gif', x: 24, y: 16 },
    pokemon_raichu_anim_shiny: { file: 'assets/cursors/raichu_anim_shiny.gif', x: 24, y: 16 },
    pokemon_pikachu_anim: { file: 'assets/cursors/pikachu_anim.gif', x: 18, y: 18 },
    pokemon_gengar_anim: { file: 'assets/cursors/gengar_anim.gif', x: 20, y: 20 },
    pokemon_pokeball: { file: 'assets/cursors/pokemon_pokeball.svg', x: 24, y: 24 }
  };

  let currentState = {
    enabled: true,
    activePresetId: 'pokemon_raichu_alolan_anim',
    trail: { enabled: true, style: 'cybersparks', length: 15, density: 2, size: 3 },
    audio: { enabled: true, preset: 'bubble', volume: 40 },
    blacklistedDomains: []
  };

  // Canvas & Physics Variables
  let canvas, ctx;
  let particles = [];
  let mouse = { x: -100, y: -100, prevX: -100, prevY: -100, speed: 0, isDown: false };
  let animFrameId = null;
  let audioCtx = null;

  // Follower Element Overlay (Fail-safe for Chrome CSP)
  let followerEl = null;
  let followerImg = null;
  let currentHotspot = { x: 24, y: 16 };

  init();

  function init() {
    setupFollowerElement();
    loadSettingsAndApply();
    setupStorageListeners();
    setupMouseListeners();
    setupCanvas();
  }

  function setupFollowerElement() {
    followerEl = document.getElementById('aether-custom-cursor-follower');
    if (!followerEl) {
      followerEl = document.createElement('div');
      followerEl.id = 'aether-custom-cursor-follower';
      followerImg = document.createElement('img');
      followerImg.id = 'aether-follower-img';
      followerEl.appendChild(followerImg);
      (document.body || document.documentElement).appendChild(followerEl);
    } else {
      followerImg = document.getElementById('aether-follower-img');
    }
  }

  function loadSettingsAndApply() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get(['aether_state'], (result) => {
        if (result && result.aether_state) {
          currentState = result.aether_state;
        }
        applyCurrentState();
      });
    } else {
      applyCurrentState();
    }
  }

  function setupStorageListeners() {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'sync' && changes.aether_state) {
          currentState = changes.aether_state.newValue;
          applyCurrentState();
        }
      });

      chrome.runtime.onMessage.addListener((message) => {
        if (message.type === 'AETHER_UPDATE_STATE' && message.state) {
          currentState = message.state;
          applyCurrentState();
        }
      });
    }
  }

  async function applyCurrentState() {
    const hostname = window.location.hostname;
    const isBlacklisted = currentState.blacklistedDomains.includes(hostname);

    if (!currentState.enabled || isBlacklisted) {
      document.documentElement.classList.remove('aether-active', 'aether-hide-native');
      if (followerEl) followerEl.classList.remove('active');
      removeCustomCursorStyles();
      stopTrailAnimation();
      return;
    }

    document.documentElement.classList.add('aether-active', 'aether-hide-native');
    if (followerEl) followerEl.classList.add('active');

    await updateCursorStyles();

    if (currentState.trail.enabled && currentState.trail.style !== 'none') {
      startTrailAnimation();
    } else {
      stopTrailAnimation();
    }
  }

  async function updateCursorStyles() {
    let styleTag = document.getElementById('aether-cursor-styles');
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = 'aether-cursor-styles';
      (document.head || document.documentElement).appendChild(styleTag);
    }

    const preset = PRESET_MAP[currentState.activePresetId] || PRESET_MAP.pokemon_raichu_alolan_anim;
    const cursorUrl = getAssetUrl(preset.file);
    const posX = preset.x;
    const posY = preset.y;

    currentHotspot = { x: posX, y: posY };

    const rasterResult = await rasterizeToPNGDataUrl(cursorUrl, 42, 42);
    const pngDataUrl = rasterResult.pngDataUrl;
    const base64Url = rasterResult.base64Url;

    if (followerImg) {
      followerImg.src = base64Url;
    }

    styleTag.textContent = `
      :root {
        --aether-cursor-default: url("${pngDataUrl}") ${posX} ${posY}, auto;
        --aether-cursor-pointer: url("${pngDataUrl}") ${posX} ${posY}, pointer;
        --aether-cursor-text: url("${pngDataUrl}") ${posX} ${posY}, text;
        --aether-cursor-grab: url("${pngDataUrl}") ${posX} ${posY}, grab;
        --aether-cursor-active: url("${pngDataUrl}") ${posX} ${posY}, crosshair;
      }
    `;
  }

  async function rasterizeToPNGDataUrl(src, width, height) {
    let dataUrlToLoad = src;
    
    if (!src.startsWith('data:')) {
      try {
        dataUrlToLoad = await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ type: 'FETCH_IMAGE_BASE64', url: src }, (response) => {
            if (response && response.dataUrl) resolve(response.dataUrl);
            else reject(response ? response.error : 'Unknown fetch error');
          });
        });
      } catch (e) {
        console.warn("AetherCursor CSP Fetch Fallback:", e);
        // If background fetch fails, we fall back to raw src
        dataUrlToLoad = src;
      }
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = width;
        tempCanvas.height = height;
        const tempCtx = tempCanvas.getContext('2d');
        tempCtx.drawImage(img, 0, 0, width, height);
        try {
          resolve({ pngDataUrl: tempCanvas.toDataURL('image/png'), base64Url: dataUrlToLoad });
        } catch (err) {
          console.warn("AetherCursor Canvas Taint:", err);
          resolve({ pngDataUrl: dataUrlToLoad, base64Url: dataUrlToLoad });
        }
      };
      img.onerror = () => resolve({ pngDataUrl: dataUrlToLoad, base64Url: dataUrlToLoad });
      img.src = dataUrlToLoad;
    });
  }

  function removeCustomCursorStyles() {
    const styleTag = document.getElementById('aether-cursor-styles');
    if (styleTag) styleTag.remove();
  }

  function getAssetUrl(path) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
      return chrome.runtime.getURL(path);
    }
    return path;
  }

  function setupCanvas() {
    canvas = document.getElementById('aether-trail-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'aether-trail-canvas';
      (document.body || document.documentElement).appendChild(canvas);
    }
    ctx = canvas.getContext('2d');
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
  }

  function resizeCanvas() {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function setupMouseListeners() {
    window.addEventListener('mousemove', (e) => {
      mouse.prevX = mouse.x;
      mouse.prevY = mouse.y;
      mouse.x = e.clientX;
      mouse.y = e.clientY;

      const dx = mouse.x - mouse.prevX;
      const dy = mouse.y - mouse.prevY;
      mouse.speed = Math.sqrt(dx * dx + dy * dy);

      if (followerEl && currentState.enabled) {
        let baseTransform = `translate3d(${mouse.x - currentHotspot.x}px, ${mouse.y - currentHotspot.y}px, 0)`;
        if (mouse.isDown) baseTransform += ' scale(0.9)';
        followerEl.style.transform = baseTransform;
        
        if (followerImg) {
           // Aerodynamic drag/momentum effect
           const targetRotation = Math.max(-35, Math.min(35, dx * 0.8));
           const stretchX = 1 + Math.min(0.15, mouse.speed * 0.005);
           const stretchY = 1 - Math.min(0.15, mouse.speed * 0.005);
           followerImg.style.transform = `rotate(${targetRotation}deg) scale(${stretchX}, ${stretchY})`;
        }
      }

      if (currentState.enabled && currentState.trail.enabled && currentState.trail.style !== 'none') {
        spawnParticles(mouse.x, mouse.y);
      }
    });

    window.addEventListener('mouseleave', () => {
      if (followerEl) followerEl.style.opacity = '0';
      if (followerImg) followerImg.style.transform = 'rotate(0deg) scale(1, 1)';
    });

    window.addEventListener('mouseenter', () => {
      if (followerEl) followerEl.style.opacity = '1';
    });

    window.addEventListener('mousedown', (e) => {
      mouse.isDown = true;
      if (followerEl) followerEl.style.transform += ' scale(0.9)';
      
      if (followerImg && currentState.activePresetId.startsWith('pokemon')) {
        followerImg.dataset.originalSrc = followerImg.src;
        followerImg.src = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0OCIgaGVpZ2h0PSI0OCIgdmlld0JveD0iMCAwIDQ4IDQ4Ij4KICA8Y2lyY2xlIGN4PSIyNCIgY3k9IjI0IiByPSIyMCIgZmlsbD0iI2ZmZmZmZiIgc3Ryb2tlPSIjMWQzNTU3IiBzdHJva2Utd2lkdGg9IjMiLz4KICA8cGF0aCBkPSJNIDQgMjQgQSAyMCAyMCAwIDAgMSA0NCAyNCBaIiBmaWxsPSIjZTYzOTQ2Ii8+CiAgPGxpbmUgeDE9IjQiIHkxPSIyNCIgeDI9IjQ0IiB5Mj0iMjQiIHN0cm9rZT0iIzFkMzU1NyIgc3Ryb2tlLXdpZHRoPSI0Ii8+CiAgPGNpcmNsZSBjeD0iMjQiIGN5PSIyNCIgcj0iNiIgZmlsbD0iI2ZmZmZmZiIgc3Ryb2tlPSIjMWQzNTU3IiBzdHJva2Utd2lkdGg9IjMiLz4KICA8Y2lyY2xlIGN4PSIyNCIgY3k9IjI0IiByPSIzIiBmaWxsPSIjZmZmZmZmIiBzdHJva2U9IiMxZDM1NTciIHN0cm9rZS13aWR0aD0iMSIvPgo8L3N2Zz4K';
      }

      if (currentState.enabled && currentState.trail.enabled) {
        spawnClickBurst(e.clientX, e.clientY);
      }
      if (currentState.enabled && currentState.audio.enabled) {
        playAudioFeedback(currentState.audio.preset, currentState.audio.volume);
      }
    });

    window.addEventListener('mouseup', () => {
      mouse.isDown = false;
      if (followerEl) followerEl.style.transform = `translate3d(${mouse.x - currentHotspot.x}px, ${mouse.y - currentHotspot.y}px, 0)`;
      
      if (followerImg && followerImg.dataset.originalSrc) {
        followerImg.src = followerImg.dataset.originalSrc;
        followerImg.dataset.originalSrc = '';
      }
    });

    document.addEventListener('mouseover', (e) => {
      if (!currentState.enabled || !currentState.audio.enabled) return;
      const target = e.target;
      if (target && (target.tagName === 'A' || target.tagName === 'BUTTON' || target.role === 'button')) {
        playAudioFeedback('hover', currentState.audio.volume / 3);
      }
    });
  }

  function spawnParticles(x, y) {
    const density = currentState.trail.density || 3;
    const baseSize = currentState.trail.size || 4;
    const style = currentState.trail.style;

    for (let i = 0; i < density; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 2 + 0.5;

      particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * baseSize + 2,
        maxLife: currentState.trail.length || 25,
        life: 0,
        style: style,
        color: getRandomColor(style)
      });
    }
  }

  function spawnClickBurst(x, y) {
    for (let i = 0; i < 20; i++) {
      const angle = (Math.PI * 2 / 20) * i;
      const speed = Math.random() * 4 + 2;

      particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * 6 + 3,
        maxLife: 35,
        life: 0,
        style: 'cybersparks',
        color: '#ffe600'
      });
    }
  }

  function getRandomColor(style) {
    if (style === 'stardust') {
      const colors = ['#ffffff', '#ffd700', '#00f3ff', '#ff007f'];
      return colors[Math.floor(Math.random() * colors.length)];
    } else if (style === 'cybersparks') {
      const colors = ['#ffe600', '#ffaa00', '#00f3ff', '#ffffff'];
      return colors[Math.floor(Math.random() * colors.length)];
    } else if (style === 'matrixcode') {
      const colors = ['#39ff14', '#00ff66', '#00cc44'];
      return colors[Math.floor(Math.random() * colors.length)];
    } else if (style === 'fluidribbon') {
      return '#ffe600';
    } else if (style === 'liquidbubbles') {
      return 'rgba(255, 230, 0, 0.6)';
    }
    return '#ffe600';
  }

  function startTrailAnimation() {
    if (!animFrameId) {
      animateParticles();
    }
  }

  function stopTrailAnimation() {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    particles = [];
  }

  function animateParticles() {
    if (!ctx || !canvas) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life++;
      p.x += p.vx;
      p.y += p.vy;

      const progress = p.life / p.maxLife;
      const alpha = 1 - progress;

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);

      if (p.style === 'fluidribbon') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - progress * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowColor = '#ffe600';
        ctx.shadowBlur = 10;
        ctx.fill();
      } else if (p.style === 'matrixcode') {
        ctx.font = `${Math.round(p.size * 2)}px monospace`;
        ctx.fillStyle = p.color;
        ctx.fillText(String.fromCharCode(0x30A0 + Math.floor(Math.random() * 96)), p.x, p.y);
      } else if (p.style === 'liquidbubbles') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + progress), 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * (1 - progress)), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.fill();
      }

      ctx.restore();

      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
      }
    }

    animFrameId = requestAnimationFrame(animateParticles);
  }

  function playAudioFeedback(type, volume) {
    try {
      if (!audioCtx) {
        const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtxClass) return;
        audioCtx = new AudioCtxClass();
      }

      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      const vol = (volume / 100) * 0.2;
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);

      if (type === 'futuristic') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1400, audioCtx.currentTime + 0.1);
      } else if (type === 'mechanical') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(260, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(60, audioCtx.currentTime + 0.05);
      } else if (type === 'laser') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1200, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(180, audioCtx.currentTime + 0.1);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(500, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(900, audioCtx.currentTime + 0.06);
      }

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.12);
    } catch {}
  }
})();

