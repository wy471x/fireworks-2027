/**
 * Procedural Web Audio synthesizer for fireworks-2027 (aligned with DESIGN.md §6).
 * Signal chain: Sources -> StereoPanner -> DynamicsCompressor (-14dB, 8:1) -> MasterGain -> destination.
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.muted = false;
    this._activeVoices = 0;
    this._maxVoices = 26;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 16;
    this.compressor.ratio.value = 8;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.75;

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.noiseBuffer = this._createNoiseBuffer(2.0);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.75, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _createNoiseBuffer(durationSec) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _canPlay() {
    if (this.muted || !this.ctx || !this.compressor) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this._activeVoices < this._maxVoices;
  }

  _createPanner(pan = 0) {
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.75, Math.min(0.75, pan));
      panner.connect(this.compressor);
      return panner;
    }
    return this.compressor;
  }

  /** §6.2.1 Launch Whoosh: bandpass 420Hz -> 1450Hz, 0.32s, gentle peak 0.07 */
  playLaunch(pan = 0, power = 1) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const out = this._createPanner(pan);
    this._activeVoices++;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.5;
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1450 * Math.min(1.25, power), now + 0.32);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.07 * Math.min(1.35, power), now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    src.start(now, Math.random() * 1.4, 0.36);
    src.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1);
    };
  }

  /** §6.2.2 Burst Boom + §6.2.3 Crackle */
  playExplosion(pan = 0, power = 1, shellType = 'peony') {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const out = this._createPanner(pan);
    const isSuper = power > 1.2;
    this._activeVoices++;

    // 1. Sub-bass chest thump: sine 125Hz -> 36Hz (0.24s)
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(shellType === 'text2027' ? 138 : 125, now);
    subOsc.frequency.exponentialRampToValueAtTime(36, now + (isSuper ? 0.32 : 0.24));

    const subPeak = isSuper ? 0.42 : 0.28;
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(subPeak, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + (isSuper ? 0.36 : 0.27));

    subOsc.connect(subGain);
    subGain.connect(out);
    subOsc.start(now);
    subOsc.stop(now + 0.4);

    // 2. Air burst noise: lowpass 2400Hz -> 260Hz (0.48s ~ 0.75s)
    const tailDur = shellType === 'willow' ? 0.75 : isSuper ? 0.68 : 0.52;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(shellType === 'willow' ? 1900 : 2400, now);
    lp.frequency.exponentialRampToValueAtTime(260, now + tailDur);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(isSuper ? 0.30 : 0.22, now + 0.012);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + tailDur);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(out);

    noise.start(now, Math.random() * 0.9, tailDur + 0.05);
    noise.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1);
    };

    // 3. Willow / Super / Text crackle sparkles
    if (shellType === 'willow' || isSuper) {
      this._scheduleCrackles(pan, now + 0.38, shellType === 'willow' ? 9 : 6, 0.72);
    } else if (shellType === 'text2027') {
      this._scheduleCrackles(pan, now + 0.28, 7, 0.55);
      this._playTone(880, now + 0.02, 0.42, 0.075, 'triangle', pan);
      this._playTone(1318.5, now + 0.06, 0.45, 0.055, 'triangle', pan);
    }
  }

  /** Micro pop for Saturn Crossette sub-bursts */
  playSubBurst(pan = 0) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const out = this._createPanner(pan);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 1.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now, Math.random() * 1.4, 0.11);
  }

  _scheduleCrackles(pan, baseTime, count, spreadSec) {
    if (!this.ctx || !this.noiseBuffer) return;
    const out = this._createPanner(pan);
    for (let i = 0; i < count; i++) {
      const t = baseTime + Math.random() * spreadSec;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2800 + Math.random() * 1800;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.04, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

      src.connect(hp);
      hp.connect(g);
      g.connect(out);
      src.start(t, Math.random() * 1.4, 0.024);
    }
  }

  _playTone(freq, startTime, duration, volume, type = 'triangle', pan = 0) {
    if (!this.ctx) return;
    const out = this._createPanner(pan);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(out);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  /** §6.2.4 Bonus Star Ring Hit Chime: pentatonic C6 -> G6 */
  playBonusChime(combo = 1, pan = 0) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const shift = Math.min(1.25, 1 + Math.max(0, combo - 1) * 0.012);
    this._playTone(1046.5 * shift, now, 0.35, 0.12, 'triangle', pan);
    this._playTone(1567.98 * shift, now + 0.06, 0.38, 0.09, 'triangle', pan);
  }

  /** §6.2.4 Final 10s Countdown Tick: warm sine pulse 660Hz, 0.09s */
  playCountdownTick(secondsLeft) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const freq = secondsLeft <= 3 ? 880 : 660;
    this._playTone(freq, now, secondsLeft <= 3 ? 0.14 : 0.09, secondsLeft <= 3 ? 0.16 : 0.12, 'sine', 0);
  }

  /** §6.2.5 Midnight Bell: A3 (220Hz) + harmonics (440, 659.25, 880), 3.4s release */
  playMidnightBell() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const partials = [
      { freq: 220, amp: 0.24, dur: 3.4 },
      { freq: 440, amp: 0.12, dur: 2.8 },
      { freq: 659.25, amp: 0.06, dur: 2.2 },
      { freq: 880, amp: 0.036, dur: 1.8 },
    ];
    for (const p of partials) {
      this._playTone(p.freq, now, p.dur, p.amp, 'sine', 0);
    }
  }
}
