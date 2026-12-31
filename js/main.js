/**
 * Main entry point for fireworks-2027.
 * Wires high-DPI Canvas, pointer gestures (tap, drag-swipe, long-press charge),
 * keyboard shortcuts (1-5, 0/A, Space, M, C, H), and the 60fps RAF loop.
 */

import { SoundEngine } from './audio.js';
import { SkylineRenderer } from './skyline.js';
import { FireworkEngine } from './fireworks.js';
import { GameController } from './game.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

const sound = new SoundEngine();
const skyline = new SkylineRenderer();
const engine = new FireworkEngine(sound, skyline);

// DOM references
const hudRoot = document.getElementById('hud');
const btnModeFree = document.getElementById('btn-mode-free');
const btnModeChallenge = document.getElementById('btn-mode-challenge');
const btnFinale = document.getElementById('btn-finale');
const btnBgm = document.getElementById('btn-bgm');
const btnMute = document.getElementById('btn-mute');
const btnClean = document.getElementById('btn-clean');
const btnRestoreHud = document.getElementById('btn-restore-hud');
const btnSalvo = document.getElementById('btn-salvo');
const salvoFill = document.getElementById('salvo-cooldown-fill');
const salvoLabel = document.getElementById('salvo-label');
const shellButtons = Array.from(document.querySelectorAll('.shell-btn'));

const challengeHud = document.getElementById('challenge-hud');
const timerValue = document.getElementById('timer-value');
const clockSub = document.getElementById('clock-sub');
const scoreValue = document.getElementById('score-value');
const comboBadge = document.getElementById('combo-badge');
const comboBarFill = document.getElementById('combo-bar-fill');

const skyHint = document.getElementById('sky-hint');
const skyCountdown = document.getElementById('sky-countdown');
const finaleBanner = document.getElementById('finale-banner');
const feverVignette = document.getElementById('fever-vignette');

const resultModal = document.getElementById('result-modal');
const resultRank = document.getElementById('result-rank');
const resultScore = document.getElementById('result-score');
const resultCombo = document.getElementById('result-combo');
const resultCount = document.getElementById('result-count');
const btnReplay = document.getElementById('btn-replay');
const btnBackFree = document.getElementById('btn-back-free');

let hintDismissed = false;
let cleanMode = false;

function dismissHint() {
  if (hintDismissed) return;
  hintDismissed = true;
  skyHint.classList.add('hidden');
}

function formatTimer(sec) {
  const clamped = Math.max(0, sec);
  const whole = Math.floor(clamped);
  const tenths = Math.floor((clamped - whole) * 10);
  const mm = String(Math.floor(whole / 60)).padStart(2, '0');
  const ss = String(whole % 60).padStart(2, '0');
  return `${mm}:${ss}.${tenths}`;
}

function formatClockSub(sec) {
  if (sec <= 0.05) return '00:00:00 · 2027';
  const elapsed = Math.min(59, Math.floor(60 - sec));
  return `23:59:${String(elapsed).padStart(2, '0')}`;
}

const uiCallbacks = {
  updateModeUI(mode) {
    btnModeFree.classList.toggle('active', mode === 'free');
    btnModeChallenge.classList.toggle('active', mode === 'challenge');
    btnFinale.classList.toggle('hidden', mode !== 'free');
    challengeHud.classList.toggle('hidden', mode !== 'challenge');
  },
  updateShellUI(shellId) {
    for (const btn of shellButtons) {
      btn.classList.toggle('active', btn.dataset.shell === shellId);
    }
  },
  updateSalvoCooldown(remain, total) {
    const onCooldown = remain > 0.02;
    btnSalvo.classList.toggle('cooldown', onCooldown);
    if (onCooldown) {
      const pct = Math.min(100, (remain / total) * 100);
      salvoFill.style.width = `${pct}%`;
      salvoLabel.textContent = `${remain.toFixed(1)}s`;
    } else {
      salvoFill.style.width = '0%';
      salvoLabel.textContent = '齐射';
    }
  },
  updateChallengeHUD(timeLeft, score, combo, comboRatio, tier) {
    timerValue.textContent = formatTimer(timeLeft);
    clockSub.textContent = formatClockSub(timeLeft);

    timerValue.classList.toggle('warn', timeLeft <= 10 && timeLeft > 3);
    timerValue.classList.toggle('urgent', timeLeft <= 3 && timeLeft > 0);

    scoreValue.textContent = score.toLocaleString('en-US');
    if (combo > 0) {
      comboBadge.textContent = combo >= 30 ? `x${combo} FEVER` : `x${combo}`;
      comboBadge.className = `combo-badge ${tier.cssClass}`;
      comboBarFill.style.width = `${Math.round(comboRatio * 100)}%`;
      comboBarFill.style.backgroundColor = tier.color;
    } else {
      comboBadge.textContent = 'x0';
      comboBadge.className = 'combo-badge tier-base';
      comboBarFill.style.width = '0%';
    }
  },
  setSkyCountdown(num) {
    if (num === null) {
      skyCountdown.classList.remove('show');
      skyCountdown.textContent = '';
      return;
    }
    skyCountdown.textContent = String(num);
    skyCountdown.classList.remove('show');
    void skyCountdown.offsetWidth; // Reflow to restart pop animation
    skyCountdown.classList.add('show');
  },
  setBanner(visible) {
    finaleBanner.classList.toggle('show', visible);
  },
  setFinaleState(active) {
    btnFinale.disabled = active;
    btnFinale.classList.toggle('playing', active);
  },
  setFever(active) {
    feverVignette.classList.toggle('active', active);
  },
  showResult(summary) {
    resultRank.textContent = summary.rank;
    resultScore.textContent = summary.score.toLocaleString('en-US');
    resultCombo.textContent = `x${summary.maxCombo}`;
    resultCount.textContent = String(summary.launchedCount);
    resultModal.classList.remove('hidden');
  },
  hideResult() {
    resultModal.classList.add('hidden');
  },
};

const game = new GameController(engine, sound, uiCallbacks);

// High-DPI responsive canvas sizing (clamped to DPR <= 2 per DESIGN.md §2.2)
let viewW = window.innerWidth;
let viewH = window.innerHeight;

function handleResize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  skyline.resize(viewW, viewH);
  engine.resize(viewW, viewH);
}

window.addEventListener('resize', handleResize);
handleResize();

// =========================================================================
// Pointer Gestures: Tap, Drag-Swipe (>=52px & >=115ms), Long-Press Charge (>260ms)
// =========================================================================
const pointer = {
  down: false,
  id: null,
  startX: 0,
  startY: 0,
  x: 0,
  y: 0,
  downTime: 0,
  isDragging: false,
  isCharging: false,
  lastSwipeX: 0,
  lastSwipeY: 0,
  lastSwipeTime: 0,
};

function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
  sound.init();
  dismissHint();

  const pos = getCanvasPos(e);
  pointer.down = true;
  pointer.id = e.pointerId;
  pointer.startX = pos.x;
  pointer.startY = pos.y;
  pointer.x = pos.x;
  pointer.y = pos.y;
  pointer.downTime = performance.now();
  pointer.isDragging = false;
  pointer.isCharging = false;
  pointer.lastSwipeX = pos.x;
  pointer.lastSwipeY = pos.y;
  pointer.lastSwipeTime = pointer.downTime;

  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // Ignore capture errors on synthetic events
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointer.down || e.pointerId !== pointer.id) return;
  const pos = getCanvasPos(e);
  pointer.x = pos.x;
  pointer.y = pos.y;

  const movedFromStart = Math.hypot(pos.x - pointer.startX, pos.y - pointer.startY);
  if (!pointer.isDragging && movedFromStart >= 18) {
    pointer.isDragging = true;
    pointer.isCharging = false;
  }

  if (pointer.isDragging) {
    const now = performance.now();
    const distFromLast = Math.hypot(pos.x - pointer.lastSwipeX, pos.y - pointer.lastSwipeY);
    if (distFromLast >= 52 && now - pointer.lastSwipeTime >= 115) {
      game.launchPlayerShot(pos.x, pos.y, 0.96);
      pointer.lastSwipeX = pos.x;
      pointer.lastSwipeY = pos.y;
      pointer.lastSwipeTime = now;
    }
  }
});

function finishPointer(e) {
  if (!pointer.down || e.pointerId !== pointer.id) return;
  const now = performance.now();
  const heldMs = now - pointer.downTime;

  if (pointer.isCharging) {
    const chargeProgress = Math.min(1, (heldMs - 260) / 1000);
    const power = 1.18 + chargeProgress * 0.24; // up to ~1.42x super shell
    game.launchPlayerShot(pointer.x, pointer.y, power);
  } else if (!pointer.isDragging) {
    // Crisp tap/click
    game.launchPlayerShot(pointer.x, pointer.y, 1.0);
  }

  pointer.down = false;
  pointer.id = null;
  pointer.isDragging = false;
  pointer.isCharging = false;
}

canvas.addEventListener('pointerup', finishPointer);
canvas.addEventListener('pointercancel', finishPointer);

// =========================================================================
// HUD Controls & Keyboard Shortcuts (§3.2)
// =========================================================================
function toggleBgm() {
  sound.init();
  const enabled = sound.toggleBgm();
  btnBgm.classList.toggle('bgm-on', enabled);
  btnBgm.classList.toggle('bgm-off', !enabled);
  btnBgm.setAttribute('aria-label', enabled ? '关闭浪漫背景音乐' : '开启浪漫背景音乐');
  btnBgm.title = enabled ? '关闭背景音乐 (B)' : '开启背景音乐 (B)';
}

function toggleMute() {
  sound.init();
  const muted = sound.toggleMute();
  btnMute.classList.toggle('muted', muted);
  btnMute.setAttribute('aria-label', muted ? '开启音效' : '静音');
  btnMute.title = muted ? '开启音效 (M)' : '静音 (M)';
}

function toggleCleanMode(force = null) {
  cleanMode = force !== null ? force : !cleanMode;
  hudRoot.classList.toggle('clean-hidden', cleanMode);
  btnRestoreHud.classList.toggle('hidden', !cleanMode);
}

btnModeFree.addEventListener('click', () => {
  sound.init();
  game.setMode('free');
});

btnModeChallenge.addEventListener('click', () => {
  sound.init();
  dismissHint();
  game.setMode('challenge');
});

btnFinale.addEventListener('click', () => {
  sound.init();
  dismissHint();
  game.triggerFinale(false);
});

btnBgm.addEventListener('click', toggleBgm);
btnMute.addEventListener('click', toggleMute);
btnClean.addEventListener('click', () => toggleCleanMode(true));
btnRestoreHud.addEventListener('click', () => toggleCleanMode(false));

btnSalvo.addEventListener('click', () => {
  sound.init();
  dismissHint();
  game.triggerSalvo();
});

for (const btn of shellButtons) {
  btn.addEventListener('click', () => {
    sound.init();
    game.setSelectedShell(btn.dataset.shell);
  });
}

btnReplay.addEventListener('click', () => {
  sound.init();
  game.startChallenge();
});

btnBackFree.addEventListener('click', () => {
  sound.init();
  game.setMode('free');
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const key = e.key.toLowerCase();
  if (key === ' ') {
    e.preventDefault();
    sound.init();
    dismissHint();
    game.triggerSalvo();
  } else if (key === '1') {
    game.setSelectedShell('peony');
  } else if (key === '2') {
    game.setSelectedShell('willow');
  } else if (key === '3') {
    game.setSelectedShell('saturn');
  } else if (key === '4') {
    game.setSelectedShell('heart');
  } else if (key === '5') {
    game.setSelectedShell('text2027');
  } else if (key === '0' || key === 'a') {
    game.setSelectedShell('auto');
  } else if (key === 'b') {
    toggleBgm();
  } else if (key === 'm') {
    toggleMute();
  } else if (key === 'c') {
    sound.init();
    dismissHint();
    game.setMode(game.mode === 'free' ? 'challenge' : 'free');
  } else if (key === 'h') {
    toggleCleanMode();
  }
});

// Gentle welcome firework on load so the night sky immediately comes alive
setTimeout(() => {
  engine.launch(viewW * 0.5, viewH * 0.30, {
    shellType: 'text2027',
    power: 1.05,
    silentLaunch: true,
    isChoreographed: true,
  });
}, 420);

// =========================================================================
// Main 60fps Animation Loop
// =========================================================================
let lastTime = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const timeSec = now / 1000;

  // Update long-press charge state
  let chargeState = null;
  if (pointer.down && !pointer.isDragging) {
    const heldMs = now - pointer.downTime;
    if (heldMs >= 260) {
      pointer.isCharging = true;
      chargeState = {
        active: true,
        x: pointer.x,
        y: pointer.y,
        progress: Math.min(1, (heldMs - 260) / 1000),
      };
    }
  }

  game.update(dt);
  engine.update(dt, timeSec);

  const shake = engine.getShakeOffset();
  ctx.save();
  if (shake.x !== 0 || shake.y !== 0) {
    ctx.translate(shake.x, shake.y);
  }

  // L0 + L1 + L2: Midnight sky, stars, dynamic sky glow, city skyline
  skyline.drawSkyAndCity(ctx, timeSec, dt);

  // L4: Rippled waterfront mirror reflection of active fireworks
  skyline.drawWaterReflection(ctx, engine.fxCanvas, timeSec);

  // L3: Main fireworks layer, bonus rings, charge ring, popups
  engine.drawOverlay(ctx, timeSec, chargeState);

  // Midnight Bell warm golden flash overlay
  if (game.screenFlashAlpha > 0.005) {
    ctx.fillStyle = `rgba(255, 226, 150, ${game.screenFlashAlpha})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  ctx.restore();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
