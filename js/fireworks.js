/**
 * High-performance 60fps Canvas firework physics engine (aligned with DESIGN.md §2).
 * - History-trail polylines (clean sky, zero muddying)
 * - 3-stage optical color transition: White-Hot Core -> Theme Hue -> Warm Ember
 * - 5 distinct shells: peony, willow, saturn (3D ring + Crossette sub-bursts), heart, text2027 (5x7 dot-matrix 3-phase)
 * - Adaptive particle cap (1800 desktop / 950 mobile)
 */

import { getPaletteById, hexToRgb, lerpColor, pickRandomPalette, pickRandomShellType } from './palettes.js';

// Crisp built-in 5x7 dot-matrix font for "2027" (OS/font independent!)
const DOT_FONT_5X7 = {
  '2': [
    '01110',
    '10001',
    '00001',
    '00110',
    '01000',
    '10000',
    '11111',
  ],
  '0': [
    '01110',
    '10001',
    '10011',
    '10101',
    '11001',
    '10001',
    '01110',
  ],
  '7': [
    '11111',
    '00001',
    '00010',
    '00100',
    '01000',
    '01000',
    '01000',
  ],
};

function easeOutCubic(t) {
  const k = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - k, 3);
}

export class FireworkEngine {
  constructor(soundEngine, skylineRenderer) {
    this.sound = soundEngine;
    this.skyline = skylineRenderer;

    this.width = 0;
    this.height = 0;
    this.horizonY = 0;
    this.isMobile = false;
    this.maxParticles = 1800;

    // Offscreen FX canvas for clean compositing & water mirror reflection
    this.fxCanvas = document.createElement('canvas');
    this.fxCtx = this.fxCanvas.getContext('2d');

    this.rockets = [];
    this.particles = [];
    this.shockwaves = [];
    this.flashes = [];
    this.popups = [];
    this.targets = [];
    this.delayedSubBursts = [];

    this.shakeTime = 0;
    this.shakeMagnitude = 0;
    this.feverActive = false;

    this.onBurst = null;
  }

  resize(width, height) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.isMobile = this.width < 768;
    this.horizonY = Math.floor(this.height * (this.isMobile ? 0.80 : 0.78));
    this.maxParticles = this.isMobile ? 950 : 1800;

    this.fxCanvas.width = this.width;
    this.fxCanvas.height = this.height;
  }

  clearAll() {
    this.rockets = [];
    this.particles = [];
    this.shockwaves = [];
    this.flashes = [];
    this.popups = [];
    this.targets = [];
    this.delayedSubBursts = [];
    this.fxCtx.clearRect(0, 0, this.width, this.height);
  }

  /** Launch a firework rocket toward (targetX, targetY) */
  launch(targetX, targetY, options = {}) {
    const shellType =
      options.shellType && options.shellType !== 'auto'
        ? options.shellType
        : pickRandomShellType();

    // Pick curated palette per shell type unless overridden
    let palette = options.palette;
    if (!palette) {
      if (shellType === 'willow') palette = getPaletteById('champagne-gold');
      else if (shellType === 'heart') palette = getPaletteById('crimson-rose');
      else if (shellType === 'text2027') palette = getPaletteById('champagne-gold');
      else palette = pickRandomPalette();
    }

    const power = options.power || 1.0; // 1.0 normal, ~1.32 super charged, 1.35 finale 2027

    // Safe viewport clamping (especially strict for text2027 so it never clips on mobile)
    let clampedX = Math.max(36, Math.min(this.width - 36, targetX));
    let clampedY = Math.max(this.height * 0.12, Math.min(this.horizonY - 54, targetY));
    if (shellType === 'text2027') {
      clampedX = Math.max(this.width * 0.22, Math.min(this.width * 0.78, clampedX));
      clampedY = Math.max(this.height * 0.18, Math.min(this.height * 0.52, clampedY));
    }

    const startX =
      options.startX !== undefined
        ? options.startX
        : Math.max(24, Math.min(this.width - 24, clampedX + (Math.random() - 0.5) * 90));
    const startY = this.horizonY + 2;

    const dx = clampedX - startX;
    const dy = clampedY - startY;
    const heightRatio = Math.max(0.15, Math.min(1, (startY - clampedY) / Math.max(1, this.horizonY)));
    // Snappy 0.36s ~ 0.58s ascent
    const flightDuration = 0.36 + heightRatio * 0.22;

    const gravity = 340;
    const vx = dx / flightDuration;
    const vy = (dy - 0.5 * gravity * flightDuration * flightDuration) / flightDuration;

    const rgb = hexToRgb(palette.primary);

    this.rockets.push({
      x: startX,
      y: startY,
      vx,
      vy,
      gravity,
      age: 0,
      duration: flightDuration,
      trail: [{ x: startX, y: startY }],
      shellType,
      palette,
      rgb,
      power,
      isSalvo: Boolean(options.isSalvo),
      isChoreographed: Boolean(options.isChoreographed),
    });

    if (!options.silentLaunch) {
      const pan = (clampedX / Math.max(1, this.width)) * 2 - 1;
      this.sound.playLaunch(pan * 0.75, power);
    }
  }

  /** Spawn rotating Champagne Gold Bonus Target Ring (Challenge Mode §5.1) */
  spawnTarget() {
    if (this.targets.length >= 2) return;
    const marginX = Math.max(70, this.width * 0.16);
    const x = marginX + Math.random() * Math.max(40, this.width - marginX * 2);
    const y = this.horizonY * (0.20 + Math.random() * 0.42);
    this.targets.push({
      x,
      y,
      radius: 46,
      life: 0,
      maxLife: 3.8,
      rotation: 0,
    });
  }

  addPopup(x, y, text, color = '#FFD166', scale = 1) {
    this.popups.push({
      x,
      y,
      text,
      color,
      scale,
      age: 0,
      duration: 1.05,
    });
  }

  _triggerShake(magnitude, duration = 0.18) {
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  /** Adaptive density factor when nearing particle cap */
  _densityScale() {
    const ratio = this.particles.length / this.maxParticles;
    if (ratio < 0.72) return 1.0;
    if (ratio < 0.92) return 0.78;
    return 0.60;
  }

  _pushParticle(p) {
    if (this.particles.length >= this.maxParticles) {
      // Evict oldest particle or one near end of life
      const idx = this.particles.findIndex((item) => item.life / item.maxLife > 0.85);
      if (idx >= 0) {
        this.particles.splice(idx, 1);
      } else {
        this.particles.shift();
      }
    }
    this.particles.push(p);
  }

  _explode(rocket) {
    const { x, y, shellType, palette, power, isSalvo, isChoreographed } = rocket;
    const coreRgb = hexToRgb(palette.core);
    const primaryRgb = hexToRgb(palette.primary);
    const emberRgb = hexToRgb(palette.ember);

    // Explosion core flash
    this.flashes.push({
      x,
      y,
      radius: (68 + 42 * power),
      r: primaryRgb.r,
      g: primaryRgb.g,
      b: primaryRgb.b,
      alpha: Math.min(0.92, 0.52 * power),
      decay: 3.1,
    });

    // Dynamic atmospheric sky wash (§1.2)
    this.skyline.addSkyGlow(x, y, primaryRgb, power);

    if (power > 1.22) {
      this._triggerShake(3.5, 0.18);
    }

    const pan = ((x / Math.max(1, this.width)) * 2 - 1) * 0.75;
    this.sound.playExplosion(pan, power, shellType);

    const density = this._densityScale();

    switch (shellType) {
      case 'willow':
        this._spawnWillow(x, y, power, density, coreRgb, primaryRgb, emberRgb);
        break;
      case 'saturn':
        this._spawnSaturn(x, y, power, density, palette);
        break;
      case 'heart':
        this._spawnHeart(x, y, power, density, coreRgb, primaryRgb, emberRgb);
        break;
      case 'text2027':
        this._spawnText2027(x, y, power, density);
        break;
      case 'peony':
      default:
        this._spawnPeony(x, y, power, density, palette);
        break;
    }

    // FEVER bonus golden stardust
    if (this.feverActive && !isChoreographed) {
      this._spawnFeverDust(x, y, 12);
    }

    // Check Bonus Target Ring hits
    const blastRadius = 56 * Math.min(1.5, power);
    const hits = [];
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (Math.hypot(t.x - x, t.y - y) <= t.radius + blastRadius) {
        hits.push(t);
        this._spawnRingHitBurst(t.x, t.y);
        this.targets.splice(i, 1);
      }
    }

    if (this.onBurst) {
      this.onBurst({ x, y, shellType, power, palette, hits, isSalvo, isChoreographed });
    }
  }

  /** #1 Peony (菊花牡丹): outer 90 + contrasting inner 36 + 1px shockwave ring */
  _spawnPeony(x, y, power, density, palette) {
    const outerCount = Math.round(90 * Math.min(1.5, power) * density);
    const innerCount = Math.round(36 * Math.min(1.4, power) * density);
    const innerPal = pickRandomPalette(palette.id);

    const cCore = hexToRgb(palette.core);
    const cPrim = hexToRgb(palette.primary);
    const cEmb = hexToRgb(palette.ember);

    const iCore = hexToRgb(innerPal.core);
    const iPrim = hexToRgb(innerPal.primary);
    const iEmb = hexToRgb(innerPal.ember);

    // 1px shockwave ring (0.24s fade)
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: 115 * power,
      age: 0,
      duration: 0.24,
      color: palette.core,
    });

    for (let i = 0; i < outerCount; i++) {
      const angle = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.08;
      const speed = (3.8 + Math.random() * 2.4) * power;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        drag: 0.972,
        gravity: 0.045,
        size: 2.3,
        life: 0,
        maxLife: 68 + Math.random() * 24,
        trailLen: 7,
        trail: [{ x, y }],
        core: cCore,
        primary: cPrim,
        ember: cEmb,
        strobe: false,
      });
    }

    for (let i = 0; i < innerCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (1.6 + Math.random() * 1.2) * power;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        drag: 0.966,
        gravity: 0.04,
        size: 1.9,
        life: 0,
        maxLife: 48 + Math.random() * 20,
        trailLen: 5,
        trail: [{ x, y }],
        core: iCore,
        primary: iPrim,
        ember: iEmb,
        strobe: true,
      });
    }
  }

  /** #2 Golden Willow (金色垂柳): 78 long silky drooping gold trails + final 35% strobe */
  _spawnWillow(x, y, power, density, cCore, cPrim, cEmb) {
    const count = Math.round(78 * Math.min(1.45, power) * density);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (2.4 + Math.random() * 2.4) * power;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.35,
        drag: 0.984,
        gravity: 0.068,
        size: 2.1,
        life: 0,
        maxLife: 115 + Math.random() * 35,
        trailLen: 12,
        trail: [{ x, y }],
        core: cCore,
        primary: cPrim,
        ember: cEmb,
        strobeLate: true,
      });
    }
  }

  /** #3 Saturn Dual Ring (星环双生): 3D tilted ring + core + 4 delayed Crossette sub-bursts */
  _spawnSaturn(x, y, power, density, palette) {
    const ringCount = Math.round(60 * Math.min(1.4, power) * density);
    const coreCount = Math.round(24 * Math.min(1.4, power) * density);
    const corePal = pickRandomPalette(palette.id);

    const rCore = hexToRgb(palette.core);
    const rPrim = hexToRgb(palette.primary);
    const rEmb = hexToRgb(palette.ember);

    const cCore = hexToRgb(corePal.core);
    const cPrim = hexToRgb(corePal.primary);
    const cEmb = hexToRgb(corePal.ember);

    const tiltX = 0.35 + Math.random() * 0.4;
    const rotZ = (Math.random() - 0.5) * 1.2;
    const cosZ = Math.cos(rotZ);
    const sinZ = Math.sin(rotZ);
    const ringSpeed = 5.2 * power;

    for (let i = 0; i < ringCount; i++) {
      const a = (Math.PI * 2 * i) / ringCount;
      const lx = Math.cos(a) * ringSpeed;
      const ly = Math.sin(a) * ringSpeed * tiltX;
      const vx = lx * cosZ - ly * sinZ;
      const vy = lx * sinZ + ly * cosZ;
      this._pushParticle({
        x,
        y,
        vx,
        vy,
        drag: 0.968,
        gravity: 0.038,
        size: 2.3,
        life: 0,
        maxLife: 72 + Math.random() * 24,
        trailLen: 6,
        trail: [{ x, y }],
        core: rCore,
        primary: rPrim,
        ember: rEmb,
        strobe: false,
      });
    }

    for (let i = 0; i < coreCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (2.0 + Math.random() * 1.4) * power;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        drag: 0.964,
        gravity: 0.038,
        size: 2.0,
        life: 0,
        maxLife: 65 + Math.random() * 20,
        trailLen: 5,
        trail: [{ x, y }],
        core: cCore,
        primary: cPrim,
        ember: cEmb,
        strobe: true,
      });
    }

    // Schedule 4 Crossette sub-bursts at 180ms along the ring quadrants
    for (let q = 0; q < 4; q++) {
      const a = (Math.PI * 0.5) * q + 0.35;
      const lx = Math.cos(a) * ringSpeed * 9.5;
      const ly = Math.sin(a) * ringSpeed * tiltX * 9.5;
      const sx = x + (lx * cosZ - ly * sinZ);
      const sy = y + (lx * sinZ + ly * cosZ);
      this.delayedSubBursts.push({
        delay: 0.18 + q * 0.025,
        x: sx,
        y: sy,
        core: cCore,
        primary: cPrim,
        ember: cEmb,
        count: Math.round(16 * density),
      });
    }
  }

  /** #4 Crimson Heart (绯红心焰): parametric heart + low gravity hover + pink-gold stardust */
  _spawnHeart(x, y, power, density, cCore, cPrim, cEmb) {
    const count = Math.round(72 * Math.min(1.4, power) * density);
    const scale = (0.28 + Math.random() * 0.06) * power;

    for (let i = 0; i < count; i++) {
      const t = (Math.PI * 2 * i) / count;
      const jitter = 0.96 + Math.random() * 0.08;
      const hx = 16 * Math.pow(Math.sin(t), 3) * scale * jitter;
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * scale * jitter;
      this._pushParticle({
        x,
        y,
        vx: hx,
        vy: hy,
        drag: 0.960,
        gravity: 0.024,
        size: 2.4,
        life: 0,
        maxLife: 82 + Math.random() * 23,
        trailLen: 5,
        trail: [{ x, y }],
        core: cCore,
        primary: cPrim,
        ember: cEmb,
        strobeLate: true,
      });
    }

    // Pink-gold inner stardust
    const goldPal = getPaletteById('champagne-gold');
    const gCore = hexToRgb(goldPal.core);
    const gPrim = hexToRgb(goldPal.primary);
    const gEmb = hexToRgb(goldPal.ember);
    const dustCount = Math.round(16 * density);
    for (let i = 0; i < dustCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.8 + Math.random() * 1.9) * power;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        drag: 0.955,
        gravity: 0.026,
        size: 1.7,
        life: 0,
        maxLife: 70 + Math.random() * 25,
        trailLen: 4,
        trail: [{ x, y }],
        core: gCore,
        primary: gPrim,
        ember: gEmb,
        strobe: true,
      });
    }
  }

  /** #5 2027 Dot-Matrix Text Shell (§2.1): crisp 5x7 matrix + 3-phase motion + violet halo */
  _spawnText2027(x, y, power, density) {
    const chars = ['2', '0', '2', '7'];
    const maxW = this.isMobile
      ? Math.min(this.width * 0.72, 290)
      : Math.min(this.width * 0.56, 360);
    const totalW = maxW * Math.min(1.28, power);
    const charCols = 5;
    const gapCols = 1.6;
    const totalCols = chars.length * charCols + (chars.length - 1) * gapCols;
    const cell = totalW / totalCols;
    const totalH = 7 * cell;

    const goldPal = getPaletteById('champagne-gold');
    const gCore = hexToRgb(goldPal.core);
    const gPrim = hexToRgb(goldPal.primary);
    const gEmb = hexToRgb(goldPal.ember);

    const startX = x - totalW * 0.5;
    const startY = y - totalH * 0.5;

    for (let ci = 0; ci < chars.length; ci++) {
      const grid = DOT_FONT_5X7[chars[ci]];
      const charOriginX = startX + ci * (charCols + gapCols) * cell;
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 5; c++) {
          if (grid[r][c] !== '1') continue;
          // Double-density dots on desktop for rich luminous strokes
          const copies = density >= 0.9 ? 2 : 1;
          for (let k = 0; k < copies; k++) {
            const tx = charOriginX + (c + 0.5) * cell + (Math.random() - 0.5) * cell * 0.25;
            const ty = startY + (r + 0.5) * cell + (Math.random() - 0.5) * cell * 0.25;
            this._pushParticle({
              isText: true,
              originX: x,
              originY: y,
              targetX: tx,
              targetY: ty,
              x,
              y,
              vx: (Math.random() - 0.5) * 0.45,
              vy: 0,
              drag: 0.985,
              gravity: 0.012,
              size: this.isMobile ? 2.2 : 2.5,
              life: 0,
              maxLife: 132 + Math.random() * 24, // ~2.2s - 2.6s at 60fps
              trailLen: 4,
              trail: [{ x, y }],
              core: gCore,
              primary: gPrim,
              ember: gEmb,
              strobe: true,
            });
          }
        }
      }
    }

    // Soft lavender guard ring (28 particles)
    const vPal = getPaletteById('royal-violet');
    const vCore = hexToRgb(vPal.core);
    const vPrim = hexToRgb(vPal.primary);
    const vEmb = hexToRgb(vPal.ember);
    const guardCount = Math.round(28 * density);
    for (let i = 0; i < guardCount; i++) {
      const a = (Math.PI * 2 * i) / guardCount;
      const spd = (4.6 + Math.random() * 0.9) * power;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.65,
        drag: 0.964,
        gravity: 0.032,
        size: 1.9,
        life: 0,
        maxLife: 70 + Math.random() * 20,
        trailLen: 5,
        trail: [{ x, y }],
        core: vCore,
        primary: vPrim,
        ember: vEmb,
        strobe: false,
      });
    }
  }

  _spawnFeverDust(x, y, count) {
    const goldPal = getPaletteById('champagne-gold');
    const cCore = hexToRgb(goldPal.core);
    const cPrim = hexToRgb(goldPal.primary);
    const cEmb = hexToRgb(goldPal.ember);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.8;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        drag: 0.96,
        gravity: 0.03,
        size: 1.6,
        life: 0,
        maxLife: 45 + Math.random() * 20,
        trailLen: 3,
        trail: [{ x, y }],
        core: cCore,
        primary: cPrim,
        ember: cEmb,
        strobe: true,
      });
    }
  }

  _spawnRingHitBurst(x, y) {
    const goldPal = getPaletteById('champagne-gold');
    const cCore = hexToRgb(goldPal.core);
    const cPrim = hexToRgb(goldPal.primary);
    const cEmb = hexToRgb(goldPal.ember);
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24;
      const spd = 2.6 + Math.random() * 2.2;
      this._pushParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        drag: 0.95,
        gravity: 0.03,
        size: 2.2,
        life: 0,
        maxLife: 42 + Math.random() * 14,
        trailLen: 5,
        trail: [{ x, y }],
        core: cCore,
        primary: cPrim,
        ember: cEmb,
        strobe: true,
      });
    }
  }

  /** 3-stage optical color: White-Hot Core (0..15%) -> Theme Hue (15..72%) -> Warm Ember (72..100%) */
  _sampleOpticalColor(p, progress) {
    if (progress < 0.15) {
      return lerpColor(p.core, p.primary, progress / 0.15);
    }
    if (progress < 0.72) {
      return p.primary;
    }
    return lerpColor(p.primary, p.ember, (progress - 0.72) / 0.28);
  }

  update(dt, timeSec) {
    const clampedDt = Math.min(dt, 0.05);
    const step = clampedDt * 60; // Normalized to 60fps frame units (§2)

    const fx = this.fxCtx;
    fx.clearRect(0, 0, this.width, this.height);
    fx.save();
    fx.globalCompositeOperation = 'lighter';
    fx.lineCap = 'round';
    fx.lineJoin = 'round';

    // 1. Update & draw delayed Saturn Crossette sub-bursts
    for (let i = this.delayedSubBursts.length - 1; i >= 0; i--) {
      const sub = this.delayedSubBursts[i];
      sub.delay -= clampedDt;
      if (sub.delay <= 0) {
        const pan = ((sub.x / Math.max(1, this.width)) * 2 - 1) * 0.75;
        this.sound.playSubBurst(pan);
        for (let k = 0; k < sub.count; k++) {
          const a = (Math.PI * 2 * k) / sub.count + (Math.random() - 0.5) * 0.2;
          const spd = 1.6 + Math.random() * 1.4;
          this._pushParticle({
            x: sub.x,
            y: sub.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            drag: 0.952,
            gravity: 0.042,
            size: 1.8,
            life: 0,
            maxLife: 34 + Math.random() * 14,
            trailLen: 4,
            trail: [{ x: sub.x, y: sub.y }],
            core: sub.core,
            primary: sub.primary,
            ember: sub.ember,
            strobe: true,
          });
        }
        this.delayedSubBursts.splice(i, 1);
      }
    }

    // 2. Update & draw rising rockets (6-frame warm gold comet trail + sparks)
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.age += clampedDt;
      r.vy += r.gravity * clampedDt;
      r.x += r.vx * clampedDt;
      r.y += r.vy * clampedDt;

      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 7) r.trail.shift();

      // Draw tapered golden tail
      for (let t = 1; t < r.trail.length; t++) {
        const frac = t / r.trail.length;
        fx.strokeStyle = `rgba(255, 214, 128, ${frac * 0.85})`;
        fx.lineWidth = (r.power > 1.2 ? 3.0 : 2.0) * frac;
        fx.beginPath();
        fx.moveTo(r.trail[t - 1].x, r.trail[t - 1].y);
        fx.lineTo(r.trail[t].x, r.trail[t].y);
        fx.stroke();
      }

      // White-hot head
      fx.fillStyle = '#FFFDF5';
      fx.beginPath();
      fx.arc(r.x, r.y, r.power > 1.2 ? 2.8 : 2.0, 0, Math.PI * 2);
      fx.fill();

      if (r.age >= r.duration) {
        this._explode(r);
        this.rockets.splice(i, 1);
      }
    }

    // 3. Update & draw particles with History-Trail polylines
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += step;
      if (p.life >= p.maxLife || p.y > this.horizonY + 8) {
        this.particles.splice(i, 1);
        continue;
      }

      const ageSec = p.life / 60;
      const progress = p.life / p.maxLife;
      const remainRatio = 1 - progress;

      if (p.isText) {
        // 3-phase 2027 text motion (§2.1)
        if (ageSec < 0.28) {
          // Phase 1: Crisp easeOutCubic bloom to dot-matrix position
          const e = easeOutCubic(ageSec / 0.28);
          p.x = p.originX + (p.targetX - p.originX) * e;
          p.y = p.originY + (p.targetY - p.originY) * e;
        } else if (ageSec < 1.20) {
          // Phase 2: Low-gravity luminous hover with gentle shimmer
          p.vy += 0.012 * step;
          p.x += (Math.sin(timeSec * 14 + i) * 0.14);
          p.y += p.vy * step * 0.22;
        } else {
          // Phase 3: Dissolve into drifting golden rain
          const dragMul = Math.pow(0.985, step);
          p.vx *= dragMul;
          p.vy = p.vy * dragMul + 0.045 * step;
          p.x += p.vx * step;
          p.y += p.vy * step;
        }
      } else {
        const dragMul = Math.pow(p.drag, step);
        p.vx *= dragMul;
        p.vy = p.vy * dragMul + p.gravity * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
      }

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > p.trailLen) {
        p.trail.shift();
      }

      // Compute optical color & alpha (alpha = remainRatio^1.4)
      let alpha = Math.pow(remainRatio, 1.4);
      if (p.strobeLate && progress > 0.65) {
        // 12Hz crackle strobe in final 35% (Willow & Heart)
        alpha *= Math.sin(timeSec * 75 + i * 3.1) > -0.15 ? 1.0 : 0.18;
      } else if (p.strobe && Math.random() < 0.22) {
        alpha *= 0.45;
      }

      const col = this._sampleOpticalColor(p, progress);

      // Tapered history polyline trail
      const len = p.trail.length;
      if (len >= 2) {
        for (let t = 1; t < len; t++) {
          const frac = t / (len - 1);
          const segAlpha = alpha * frac * 0.85;
          if (segAlpha < 0.015) continue;
          fx.strokeStyle = `rgba(${col.r}, ${col.g}, ${col.b}, ${segAlpha})`;
          fx.lineWidth = Math.max(0.4, p.size * frac);
          fx.beginPath();
          fx.moveTo(p.trail[t - 1].x, p.trail[t - 1].y);
          fx.lineTo(p.trail[t].x, p.trail[t].y);
          fx.stroke();
        }
      }

      // Bright particle head
      fx.fillStyle = `rgba(${col.r}, ${col.g}, ${col.b}, ${Math.min(1, alpha * 1.15)})`;
      fx.beginPath();
      fx.arc(p.x, p.y, Math.max(0.8, p.size * 0.62), 0, Math.PI * 2);
      fx.fill();
    }

    // 4. Peony 1px expanding shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += clampedDt;
      if (sw.age >= sw.duration) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const p = sw.age / sw.duration;
      const r = sw.radius + (sw.maxRadius - sw.radius) * easeOutCubic(p);
      fx.strokeStyle = `rgba(255, 246, 214, ${(1 - p) * 0.55})`;
      fx.lineWidth = 1.2;
      fx.beginPath();
      fx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      fx.stroke();
    }

    // 5. Burst core flashes
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.alpha -= f.decay * clampedDt;
      if (f.alpha <= 0.01) {
        this.flashes.splice(i, 1);
        continue;
      }
      const grad = fx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
      grad.addColorStop(0, `rgba(255, 252, 240, ${f.alpha})`);
      grad.addColorStop(0.35, `rgba(${f.r}, ${f.g}, ${f.b}, ${f.alpha * 0.5})`);
      grad.addColorStop(1, `rgba(${f.r}, ${f.g}, ${f.b}, 0)`);
      fx.fillStyle = grad;
      fx.beginPath();
      fx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      fx.fill();
    }

    fx.restore();

    // 6. Update Bonus Target Rings
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      t.life += clampedDt;
      t.rotation += clampedDt * 1.1;
      if (t.life >= t.maxLife) {
        this.targets.splice(i, 1);
      }
    }

    // 7. Update floating popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += clampedDt;
      pop.y -= 38 * clampedDt;
      if (pop.age >= pop.duration) {
        this.popups.splice(i, 1);
      }
    }

    // 8. Decay screen shake
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - clampedDt);
      if (this.shakeTime === 0) this.shakeMagnitude = 0;
    }
  }

  /** Draw FX layer, Bonus Target Rings, Charge Ring, and Popups onto main canvas */
  drawOverlay(ctx, timeSec, chargeState = null) {
    ctx.drawImage(this.fxCanvas, 0, 0);

    // Rotating Champagne Gold Bonus Target Rings (§5.1)
    for (const t of this.targets) {
      const fadeIn = Math.min(1, t.life / 0.25);
      const fadeOut = Math.min(1, (t.maxLife - t.life) / 0.45);
      const alpha = Math.max(0, Math.min(1, fadeIn * fadeOut));
      const pulse = 1 + 0.06 * Math.sin(timeSec * 6);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(t.x, t.y);

      // Soft warm halo
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, t.radius * 1.15);
      grad.addColorStop(0, 'rgba(255, 209, 102, 0.22)');
      grad.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Rotating dashed golden ring
      ctx.rotate(t.rotation);
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, t.radius * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner star emblem
      ctx.rotate(-t.rotation * 2);
      ctx.fillStyle = '#FFF6D6';
      ctx.font = '700 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦', 0, 1);

      ctx.restore();
    }

    // Long-press golden breathing charge ring (§3.1)
    if (chargeState && chargeState.active) {
      const { x, y, progress } = chargeState; // progress in [0, 1]
      const radius = 18 + progress * 28;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 209, 102, ${0.45 + progress * 0.5})`;
      ctx.lineWidth = 2 + progress * 1.5;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Inner progress arc
      ctx.strokeStyle = '#FFF6D6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, radius - 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();

      // Converging charge sparks
      for (let i = 0; i < 6; i++) {
        const a = timeSec * 4 + (Math.PI * 2 * i) / 6;
        const dist = radius * (1.35 - ((timeSec * 1.8 + i * 0.17) % 1) * 0.95);
        ctx.fillStyle = 'rgba(255, 246, 214, 0.85)';
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * dist, y + Math.sin(a) * dist, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating score / PERFECT popups
    for (const pop of this.popups) {
      const p = pop.age / pop.duration;
      const alpha = p < 0.18 ? p / 0.18 : Math.max(0, 1 - (p - 0.18) / 0.82);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(17 * pop.scale)}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(5, 8, 22, 0.85)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  getShakeOffset() {
    if (this.shakeTime <= 0 || this.shakeMagnitude <= 0) return { x: 0, y: 0 };
    return {
      x: (Math.random() - 0.5) * 2 * this.shakeMagnitude,
      y: (Math.random() - 0.5) * 2 * this.shakeMagnitude,
    };
  }
}
