/**
 * Procedural New Year's Eve waterfront cityscape, starry sky,
 * dynamic atmospheric glow, and real-time rippled water reflections.
 */

export class SkylineRenderer {
  constructor() {
    this.width = 0;
    this.height = 0;
    this.horizonY = 0;

    this.stars = [];
    this.backBuildings = [];
    this.frontBuildings = [];
    this.promenadeLights = [];
    this.glows = []; // Dynamic sky glows from firework bursts

    this.staticCanvas = document.createElement('canvas');
    this.staticCtx = this.staticCanvas.getContext('2d');
  }

  resize(width, height) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    const isMobile = this.width < 768;
    this.horizonY = Math.floor(this.height * (isMobile ? 0.80 : 0.78));

    this.staticCanvas.width = this.width;
    this.staticCanvas.height = this.height;

    this._generateStars();
    this._generateCity();
    this._bakeStaticScene();
  }

  addSkyGlow(x, y, colorRgb, intensity = 1) {
    this.glows.push({
      x,
      y,
      r: colorRgb.r,
      g: colorRgb.g,
      b: colorRgb.b,
      alpha: Math.min(0.45, 0.22 * intensity),
      radius: Math.max(this.width, this.height) * (0.28 + 0.1 * intensity),
    });
    if (this.glows.length > 12) {
      this.glows.shift();
    }
  }

  _seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  _generateStars() {
    const rand = this._seededRandom(20270101);
    const count = Math.min(130, Math.floor((this.width * this.horizonY) / 7500));
    this.stars = [];
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: rand() * this.width,
        y: rand() * (this.horizonY * 0.76),
        size: 0.7 + rand() * 1.5,
        phase: rand() * Math.PI * 2,
        speed: 0.8 + rand() * 2.2,
        alpha: 0.35 + rand() * 0.55,
      });
    }
  }

  _generateCity() {
    const rand = this._seededRandom(20261231);
    const w = this.width;
    const h = this.height;
    const maxBackH = Math.min(h * 0.22, 190);
    const maxFrontH = Math.min(h * 0.17, 145);

    this.backBuildings = [];
    let x = -10;
    while (x < w + 20) {
      const bw = 26 + rand() * 44;
      const bh = maxBackH * (0.35 + rand() * 0.65);
      const hasSpire = rand() < 0.22;
      this.backBuildings.push({
        x,
        w: bw,
        h: bh,
        spireH: hasSpire ? 14 + rand() * 28 : 0,
      });
      x += bw - (2 + rand() * 6);
    }

    // Landmark New Year Tower near 70% width (keeps center open for "2027" fireworks)
    const landmarkX = w * 0.72;
    this.landmark = {
      x: landmarkX,
      baseW: Math.max(20, Math.min(34, w * 0.028)),
      towerH: Math.min(h * 0.28, 230),
    };

    this.frontBuildings = [];
    x = -8;
    while (x < w + 16) {
      const bw = 22 + rand() * 40;
      const bh = maxFrontH * (0.28 + rand() * 0.72);
      const roofStyle = rand() < 0.2 ? 'slanted' : rand() < 0.35 ? 'stepped' : 'flat';
      const windows = [];
      const cols = Math.max(2, Math.floor((bw - 8) / 7));
      const rows = Math.max(2, Math.floor((bh - 10) / 9));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rand() < 0.36) {
            const warm = rand() < 0.78;
            windows.push({
              ox: 5 + c * 7,
              oy: 7 + r * 9,
              color: warm
                ? rand() < 0.5
                  ? '#FFD98A'
                  : '#FFB85C'
                : '#8CE8FF',
              alpha: 0.45 + rand() * 0.45,
            });
          }
        }
      }
      this.frontBuildings.push({
        x,
        w: bw,
        h: bh,
        roofStyle,
        windows,
      });
      x += bw + (rand() < 0.3 ? 3 + rand() * 6 : -2);
    }

    // Waterfront promenade lights
    this.promenadeLights = [];
    const spacing = Math.max(26, Math.min(48, w / 22));
    for (let px = spacing * 0.5; px < w; px += spacing) {
      this.promenadeLights.push({
        x: px,
        warm: rand() < 0.75,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  _bakeStaticScene() {
    const ctx = this.staticCtx;
    const w = this.width;
    const h = this.height;
    const hy = this.horizonY;

    ctx.clearRect(0, 0, w, h);

    // 1. Deep New Year's Eve sky gradient (§1.2)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, hy);
    skyGrad.addColorStop(0, '#050816');
    skyGrad.addColorStop(0.55, '#0A1228');
    skyGrad.addColorStop(0.85, '#131E3A');
    skyGrad.addColorStop(1, '#1D2A4A');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, hy);

    // Subtle crescent moon in top-left sky
    const moonX = w * 0.14;
    const moonY = hy * 0.19;
    const moonR = Math.max(12, Math.min(20, w * 0.018));
    ctx.save();
    const moonHalo = ctx.createRadialGradient(moonX, moonY, moonR * 0.3, moonX, moonY, moonR * 4.2);
    moonHalo.addColorStop(0, 'rgba(255, 240, 200, 0.22)');
    moonHalo.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF4D4';
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#070E23';
    ctx.beginPath();
    ctx.arc(moonX + moonR * 0.36, moonY - moonR * 0.14, moonR * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Water base gradient
    const waterGrad = ctx.createLinearGradient(0, hy, 0, h);
    waterGrad.addColorStop(0, '#0D1936');
    waterGrad.addColorStop(0.45, '#070F24');
    waterGrad.addColorStop(1, '#030713');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, hy, w, h - hy);

    // 3. Back skyline silhouette
    ctx.fillStyle = '#0C1630';
    for (const b of this.backBuildings) {
      ctx.fillRect(b.x, hy - b.h, b.w, b.h);
      if (b.spireH > 0) {
        ctx.fillRect(b.x + b.w * 0.5 - 1, hy - b.h - b.spireH, 2, b.spireH);
      }
    }

    // 4. Landmark spire tower
    if (this.landmark) {
      const { x, baseW, towerH } = this.landmark;
      ctx.fillStyle = '#0A1328';
      ctx.beginPath();
      ctx.moveTo(x - baseW * 0.55, hy);
      ctx.lineTo(x - baseW * 0.18, hy - towerH * 0.72);
      ctx.lineTo(x + baseW * 0.18, hy - towerH * 0.72);
      ctx.lineTo(x + baseW * 0.55, hy);
      ctx.closePath();
      ctx.fill();

      // Observation spheres
      ctx.beginPath();
      ctx.arc(x, hy - towerH * 0.42, baseW * 0.42, 0, Math.PI * 2);
      ctx.arc(x, hy - towerH * 0.68, baseW * 0.28, 0, Math.PI * 2);
      ctx.fill();

      // Antenna spire
      ctx.fillRect(x - 1.2, hy - towerH, 2.4, towerH * 0.32);

      // Warm lit ring on observation deck
      ctx.fillStyle = 'rgba(255, 198, 108, 0.7)';
      ctx.fillRect(x - baseW * 0.34, hy - towerH * 0.43, baseW * 0.68, 2);
      ctx.fillStyle = 'rgba(255, 92, 128, 0.85)';
      ctx.beginPath();
      ctx.arc(x, hy - towerH, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Front skyline silhouette + lit windows
    for (const b of this.frontBuildings) {
      ctx.fillStyle = '#060C1C';
      ctx.fillRect(b.x, hy - b.h, b.w, b.h);
      if (b.roofStyle === 'stepped') {
        ctx.fillRect(b.x + b.w * 0.2, hy - b.h - 7, b.w * 0.6, 7);
      } else if (b.roofStyle === 'slanted') {
        ctx.beginPath();
        ctx.moveTo(b.x, hy - b.h);
        ctx.lineTo(b.x + b.w, hy - b.h - 9);
        ctx.lineTo(b.x + b.w, hy - b.h);
        ctx.closePath();
        ctx.fill();
      }
      for (const win of b.windows) {
        ctx.fillStyle = win.color;
        ctx.globalAlpha = win.alpha;
        ctx.fillRect(b.x + win.ox, hy - b.h + win.oy, 3, 4);
      }
      ctx.globalAlpha = 1;
    }

    // 6. Mirrored dark city reflection on water
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, hy, w, h - hy);
    ctx.clip();
    ctx.globalAlpha = 0.26;
    ctx.fillStyle = '#040814';
    for (const b of this.frontBuildings) {
      const rh = Math.min(h - hy, b.h * 0.65);
      ctx.fillRect(b.x, hy, b.w, rh);
    }
    ctx.restore();

    // Horizon waterline rim
    ctx.fillStyle = 'rgba(130, 175, 255, 0.16)';
    ctx.fillRect(0, hy, w, 1.5);
  }

  /** Draw sky, stars, dynamic atmospheric glow, and city before fireworks */
  drawSkyAndCity(ctx, timeSec, dt) {
    // Draw baked backdrop
    ctx.drawImage(this.staticCanvas, 0, 0);

    // Dynamic atmospheric glow in sky from active fireworks
    for (let i = this.glows.length - 1; i >= 0; i--) {
      const g = this.glows[i];
      g.alpha -= dt * 0.28;
      if (g.alpha <= 0.004) {
        this.glows.splice(i, 1);
        continue;
      }
      const grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.radius);
      grad.addColorStop(0, `rgba(${g.r}, ${g.g}, ${g.b}, ${g.alpha})`);
      grad.addColorStop(1, `rgba(${g.r}, ${g.g}, ${g.b}, 0)`);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, this.width, this.horizonY);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.horizonY);
      ctx.restore();
    }

    // Twinkling stars
    ctx.save();
    for (const s of this.stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(timeSec * s.speed + s.phase);
      ctx.fillStyle = `rgba(220, 232, 255, ${s.alpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Landmark red aviation beacon (2.4s breathing pulse)
    if (this.landmark) {
      const bx = this.landmark.x;
      const by = this.horizonY - this.landmark.towerH;
      const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin((timeSec * Math.PI * 2) / 2.4));
      const halo = ctx.createRadialGradient(bx, by, 1, bx, by, 9);
      halo.addColorStop(0, `rgba(255, 59, 48, ${0.8 * pulse})`);
      halo.addColorStop(1, 'rgba(255, 59, 48, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(bx, by, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 92, 82, ${0.5 + 0.5 * pulse})`;
      ctx.beginPath();
      ctx.arc(bx, by, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Draw foreground skyline silhouette cutout + real-time rippled water reflection
   * of the fireworks FX canvas + shimmering waterfront lights.
   */
  drawWaterReflection(ctx, fxCanvas, timeSec) {
    const w = this.width;
    const h = this.height;
    const hy = this.horizonY;
    const waterH = h - hy;
    if (waterH <= 2) return;

    // 1. Real-time rippled mirror of fxCanvas onto the water band
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, hy, w, waterH);
    ctx.clip();

    const strips = 22;
    const stripH = Math.ceil(waterH / strips);
    // Source region in sky above horizon (mirror closest 68% of sky)
    const srcSpanY = hy * 0.78;

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < strips; i++) {
      const t = i / strips; // 0 near horizon -> 1 near bottom
      const destY = hy + i * stripH;
      const srcY = Math.max(0, hy - (t + 1 / strips) * srcSpanY);
      const srcH = Math.max(1, srcSpanY / strips);

      const waveOffset =
        Math.sin(timeSec * 3.1 + i * 0.68) * (1.8 + t * 7.5) +
        Math.cos(timeSec * 1.9 - i * 0.42) * (1.0 + t * 3.2);

      // Flip each strip vertically for authentic mirror reflection
      ctx.save();
      ctx.globalAlpha = (1 - t * 0.72) * 0.52;
      ctx.translate(waveOffset, destY + stripH);
      ctx.scale(1, -1);
      ctx.drawImage(fxCanvas, 0, srcY, w, srcH, 0, 0, w, stripH + 1);
      ctx.restore();
    }

    // 2. Shimmering promenade lights + vertical water streaks
    ctx.globalCompositeOperation = 'lighter';
    for (const light of this.promenadeLights) {
      const pulse = 0.65 + 0.35 * Math.sin(timeSec * 2.4 + light.phase);
      const col = light.warm
        ? `rgba(255, 206, 128, ${0.42 * pulse})`
        : `rgba(128, 224, 255, ${0.35 * pulse})`;

      // Promenade dot on shoreline
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(light.x, hy - 1, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Rippled water streak below it
      const streakH = waterH * (0.28 + 0.14 * pulse);
      const wobble = Math.sin(timeSec * 3.6 + light.phase) * 2.2;
      const grad = ctx.createLinearGradient(light.x, hy, light.x, hy + streakH);
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(light.x - 1.5 + wobble * 0.3, hy + 2, 3, streakH);
    }

    // 3. Subtle horizontal water shimmer lines
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(180, 215, 255, 0.035)';
    for (let i = 0; i < 6; i++) {
      const ry = hy + 6 + ((i * 19 + timeSec * 8) % Math.max(12, waterH - 8));
      const rx = ((i * 173 + timeSec * 14) % (w + 120)) - 60;
      ctx.fillRect(rx, ry, 50 + (i % 3) * 35, 1);
    }

    ctx.restore();
  }
}
