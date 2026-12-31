/**
 * Game state controller for fireworks-2027 (aligned with DESIGN.md §5).
 * Manages Free Play, 60-second Countdown Challenge, Combo/FEVER system,
 * Salvo cooldown, and the 8.5-second 2027 Midnight Finale choreography.
 */

import { getPaletteById, pickRandomPalette, pickRandomShellType } from './palettes.js';

const CHALLENGE_DURATION = 60.0;
const COMBO_WINDOW = 1.8;
const SALVO_COOLDOWN = 3.0;

export class GameController {
  constructor(engine, sound, uiCallbacks) {
    this.engine = engine;
    this.sound = sound;
    this.ui = uiCallbacks;

    this.mode = 'free'; // 'free' | 'challenge'
    this.selectedShell = 'auto'; // 'auto' | 'peony' | 'willow' | 'saturn' | 'heart' | 'text2027'

    // Challenge state
    this.timeLeft = CHALLENGE_DURATION;
    this.challengeActive = false;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.launchedCount = 0;
    this.lastCountdownSec = 11;
    this.nextTargetTimer = 3.2;

    // Salvo cooldown
    this.salvoCooldown = 0;

    // Finale timeline state
    this.finaleActive = false;
    this.finaleTime = 0;
    this.finaleEvents = [];
    this.finaleShowResult = false;
    this.screenFlashAlpha = 0;

    // Wire burst callback from physics engine
    this.engine.onBurst = (info) => this._handleBurst(info);
  }

  setMode(mode) {
    if (mode !== 'free' && mode !== 'challenge') return;
    this.mode = mode;
    this._cancelFinale();
    this.engine.targets = [];
    this.engine.feverActive = false;
    this.ui.hideResult();
    this.ui.setBanner(false);
    this.ui.setSkyCountdown(null);

    if (mode === 'challenge') {
      this.startChallenge();
    } else {
      this.challengeActive = false;
      this.ui.updateModeUI('free');
      this.ui.setFever(false);
    }
  }

  startChallenge() {
    this.mode = 'challenge';
    this._cancelFinale();
    this.engine.targets = [];
    this.engine.feverActive = false;

    this.timeLeft = CHALLENGE_DURATION;
    this.challengeActive = true;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.launchedCount = 0;
    this.lastCountdownSec = 11;
    this.nextTargetTimer = 2.8;
    this.salvoCooldown = 0;

    this.ui.hideResult();
    this.ui.setBanner(false);
    this.ui.setSkyCountdown(null);
    this.ui.setFever(false);
    this.ui.updateModeUI('challenge');
    this.ui.updateChallengeHUD(this.timeLeft, this.score, this.combo, 0, this._getComboTier());
  }

  setSelectedShell(shellId) {
    this.selectedShell = shellId;
    this.ui.updateShellUI(shellId);
  }

  launchPlayerShot(x, y, power = 1.0) {
    this.launchedCount++;
    this.engine.launch(x, y, {
      shellType: this.selectedShell,
      power,
    });
  }

  /** Trigger 6-shot fan Salvo with 3.0s cooldown (§3.1) */
  triggerSalvo() {
    if (this.salvoCooldown > 0) return false;
    this.salvoCooldown = SALVO_COOLDOWN;

    const w = this.engine.width;
    const hy = this.engine.horizonY;
    const count = 6;
    const leftToRight = Math.random() < 0.5;

    for (let i = 0; i < count; i++) {
      const idx = leftToRight ? i : count - 1 - i;
      const frac = 0.14 + (idx / (count - 1)) * 0.72;
      const tx = w * frac + (Math.random() - 0.5) * 24;
      const ty = hy * (0.20 + Math.random() * 0.28);

      let shellType;
      if (i === 2) {
        shellType = 'willow';
      } else if (this.selectedShell !== 'auto' && i % 2 === 0) {
        shellType = this.selectedShell;
      } else {
        shellType = pickRandomShellType();
      }

      setTimeout(() => {
        this.launchedCount++;
        this.engine.launch(tx, ty, {
          shellType,
          power: 1.08,
          isSalvo: true,
        });
      }, i * 95);
    }
    return true;
  }

  /** Trigger the 8.5s 2027 Midnight Finale Choreography (§5.2) */
  triggerFinale(showResultAfter = false) {
    if (this.finaleActive) return;
    this.finaleActive = true;
    this.finaleTime = 0;
    this.finaleShowResult = showResultAfter;
    this.engine.targets = [];
    this.ui.setSkyCountdown(null);
    this.ui.setFinaleState(true);

    const w = this.engine.width;
    const hy = this.engine.horizonY;
    const events = [];

    // Act 1 (T + 0.0s ~ 1.2s): Midnight Bell + golden wash + 9 Golden Willows sweeping left -> right
    events.push({
      t: 0.0,
      run: () => {
        this.sound.playMidnightBell();
        this.screenFlashAlpha = 0.20;
      },
    });
    for (let i = 0; i < 9; i++) {
      const frac = 0.10 + (i / 8) * 0.80;
      events.push({
        t: i * 0.085,
        run: () => {
          this.engine.launch(w * frac, hy * (0.24 + (i % 3) * 0.06), {
            shellType: 'willow',
            palette: getPaletteById('champagne-gold'),
            power: 1.15,
            isChoreographed: true,
          });
        },
      });
    }

    // Act 2 (T + 1.2s ~ 3.2s): 3 staggered fan salvos (5 shots each, 0.65s apart)
    const waves = [
      { t: 1.25, shells: ['heart', 'saturn', 'heart', 'saturn', 'heart'], pals: ['crimson-rose', 'electric-cyan'] },
      { t: 1.90, shells: ['saturn', 'peony', 'saturn', 'peony', 'saturn'], pals: ['royal-violet', 'champagne-gold'] },
      { t: 2.55, shells: ['peony', 'peony', 'willow', 'peony', 'peony'], pals: ['mint-jade', 'champagne-gold'] },
    ];
    for (const wave of waves) {
      wave.shells.forEach((shell, idx) => {
        const frac = 0.16 + (idx / 4) * 0.68;
        events.push({
          t: wave.t + idx * 0.06,
          run: () => {
            this.engine.launch(w * frac, hy * (0.22 + (idx % 2) * 0.10), {
              shellType: shell,
              palette: getPaletteById(wave.pals[idx % wave.pals.length]),
              power: 1.12,
              isChoreographed: true,
            });
          },
        });
      });
    }

    // Act 3 (T + 3.2s ~ 5.8s): Giant 1.35x "2027" centerpiece + twin flanking Golden Willows + Banner
    events.push({
      t: 3.25,
      run: () => {
        this.engine.launch(w * 0.5, hy * 0.34, {
          shellType: 'text2027',
          palette: getPaletteById('champagne-gold'),
          power: 1.35,
          startX: w * 0.5,
          isChoreographed: true,
        });
        this.engine.launch(w * 0.24, hy * 0.32, {
          shellType: 'willow',
          palette: getPaletteById('champagne-gold'),
          power: 1.2,
          isChoreographed: true,
        });
        this.engine.launch(w * 0.76, hy * 0.32, {
          shellType: 'willow',
          palette: getPaletteById('champagne-gold'),
          power: 1.2,
          isChoreographed: true,
        });
      },
    });
    events.push({
      t: 3.75,
      run: () => {
        this.ui.setBanner(true);
      },
    });

    // Act 4 (T + 5.8s ~ 8.5s): 10-shot high-altitude gold/silver cascade finale
    for (let i = 0; i < 10; i++) {
      const frac = 0.12 + Math.random() * 0.76;
      events.push({
        t: 5.75 + i * 0.14,
        run: () => {
          this.engine.launch(w * frac, hy * (0.16 + Math.random() * 0.24), {
            shellType: i % 2 === 0 ? 'willow' : 'peony',
            palette: i % 3 === 0 ? getPaletteById('electric-cyan') : getPaletteById('champagne-gold'),
            power: 1.15,
            isChoreographed: true,
          });
        },
      });
    }

    // Banner fade & optional result card
    events.push({
      t: 7.3,
      run: () => {
        this.ui.setBanner(false);
      },
    });
    events.push({
      t: 8.5,
      run: () => {
        this.finaleActive = false;
        this.ui.setFinaleState(false);
        if (this.finaleShowResult) {
          this.ui.showResult(this._buildResultSummary());
        }
      },
    });

    this.finaleEvents = events.sort((a, b) => a.t - b.t);
  }

  _cancelFinale() {
    this.finaleActive = false;
    this.finaleEvents = [];
    this.finaleShowResult = false;
    this.ui.setFinaleState(false);
  }

  _getComboTier() {
    if (this.combo >= 30) return { label: 'FEVER', mult: 3.0, color: '#FFD166', cssClass: 'tier-fever' };
    if (this.combo >= 15) return { label: '2.0x', mult: 2.0, color: '#C77DFF', cssClass: 'tier-violet' };
    if (this.combo >= 5) return { label: '1.5x', mult: 1.5, color: '#48CAE4', cssClass: 'tier-cyan' };
    return { label: '1.0x', mult: 1.0, color: '#F8FAFC', cssClass: 'tier-base' };
  }

  _handleBurst({ x, y, shellType, power, hits, isSalvo, isChoreographed }) {
    if (this.mode !== 'challenge' || !this.challengeActive || isChoreographed) {
      return;
    }

    // Increment combo
    this.combo += 1;
    this.comboTimer = COMBO_WINDOW;

    // Base score per DESIGN.md §5.1
    let base = 100;
    if (shellType === 'text2027') base = 300;
    else if (power > 1.2) base = 250;
    else if (isSalvo) base = 120;

    // Bonus Target Ring hit(s)
    let hitBonus = 0;
    if (hits && hits.length > 0) {
      this.combo += 3 * hits.length;
      hitBonus = 500 * hits.length;
      this.salvoCooldown = Math.max(0, this.salvoCooldown - 1.5 * hits.length);
      const pan = ((x / Math.max(1, this.engine.width)) * 2 - 1) * 0.75;
      this.sound.playBonusChime(this.combo, pan);
      this.engine.addPopup(x, y - 26, `PERFECT +${hitBonus}`, '#FFD166', 1.2);
    }

    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const tier = this._getComboTier();
    const earned = Math.round(base * tier.mult) + hitBonus;
    this.score += earned;

    const isFever = this.combo >= 30;
    this.engine.feverActive = isFever;
    this.ui.setFever(isFever);

    if (!hits || hits.length === 0) {
      this.engine.addPopup(
        x,
        y - 12,
        `+${earned}`,
        power > 1.2 ? '#FFF6D6' : tier.color,
        power > 1.2 ? 1.05 : 0.88
      );
    }
  }

  _buildResultSummary() {
    let rank = '星火守岁人';
    if (this.score >= 35000) rank = '2027 烟花总导演';
    else if (this.score >= 20000) rank = '零点追光者';
    else if (this.score >= 9000) rank = '江畔烟火师';

    return {
      score: this.score,
      maxCombo: this.maxCombo,
      launchedCount: this.launchedCount,
      rank,
    };
  }

  update(dt) {
    const clampedDt = Math.min(dt, 0.05);

    // Decay Salvo cooldown
    if (this.salvoCooldown > 0) {
      this.salvoCooldown = Math.max(0, this.salvoCooldown - clampedDt);
    }
    this.ui.updateSalvoCooldown(this.salvoCooldown, SALVO_COOLDOWN);

    // Decay Midnight Bell screen flash
    if (this.screenFlashAlpha > 0) {
      this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - clampedDt * 0.42);
    }

    // Update Finale timeline
    if (this.finaleActive) {
      this.finaleTime += clampedDt;
      while (this.finaleEvents.length > 0 && this.finaleEvents[0].t <= this.finaleTime) {
        const ev = this.finaleEvents.shift();
        ev.run();
      }
    }

    // Update 60s Challenge Loop
    if (this.mode === 'challenge' && this.challengeActive) {
      this.timeLeft = Math.max(0, this.timeLeft - clampedDt);

      // Combo decay
      if (this.combo > 0) {
        this.comboTimer -= clampedDt;
        if (this.comboTimer <= 0) {
          this.combo = 0;
          this.comboTimer = 0;
          this.engine.feverActive = false;
          this.ui.setFever(false);
        }
      }

      // Bonus Target Ring spawner (every 6.5 ~ 8.5s)
      if (this.timeLeft > 4.0) {
        this.nextTargetTimer -= clampedDt;
        if (this.nextTargetTimer <= 0) {
          this.engine.spawnTarget();
          this.nextTargetTimer = 6.5 + Math.random() * 2.0;
        }
      }

      // Final 10 seconds countdown prelude
      const ceilSec = Math.ceil(this.timeLeft);
      if (ceilSec <= 10 && ceilSec >= 1 && ceilSec < this.lastCountdownSec) {
        this.lastCountdownSec = ceilSec;
        this.sound.playCountdownTick(ceilSec);
        this.ui.setSkyCountdown(ceilSec);

        // Alternate left/right golden companion firework
        const sideX = ceilSec % 2 === 0 ? this.engine.width * 0.18 : this.engine.width * 0.82;
        this.engine.launch(sideX, this.engine.horizonY * 0.30, {
          shellType: ceilSec <= 3 ? 'willow' : 'peony',
          palette: getPaletteById('champagne-gold'),
          power: 1.05,
          isChoreographed: true,
        });
      }

      const comboRatio = this.combo > 0 ? Math.max(0, this.comboTimer / COMBO_WINDOW) : 0;
      this.ui.updateChallengeHUD(this.timeLeft, this.score, this.combo, comboRatio, this._getComboTier());

      // Zero hour -> 2027 Midnight Finale!
      if (this.timeLeft <= 0) {
        this.challengeActive = false;
        this.engine.feverActive = false;
        this.ui.setFever(false);
        this.triggerFinale(true);
      }
    }
  }
}
