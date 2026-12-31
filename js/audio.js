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

    // Romantic nocturnal BGM state
    this.bgmEnabled = true;
    this.bgmGain = null;
    this.bgmDelayInput = null;
    this._bgmTimer = null;
    this._bgmNextTime = 0;
    this._bgmStep = 0;
    this._bgmPhrase = 0;
    this._bgmStarted = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => {
          if (this.bgmEnabled && !this._bgmStarted) {
            this.startBGM();
          } else if (this.bgmEnabled) {
            this._scheduleBGM();
          }
        }).catch(() => {});
      } else if (this.bgmEnabled && !this._bgmStarted) {
        this.startBGM();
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
    this.masterGain.gain.value = this.muted ? 0 : 0.85;

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.noiseBuffer = this._createNoiseBuffer(2.0);
    this._setupBGMBus();
    if (this.bgmEnabled) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => this.startBGM()).catch(() => {});
      } else {
        this.startBGM();
      }
    }
  }

  _setupBGMBus() {
    if (!this.ctx || !this.compressor) return;

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.0001;
    this.bgmGain.connect(this.compressor);

    // Dreamy nocturnal echo bus (feedback delay with warm lowpass damping)
    const delay = this.ctx.createDelay(1.0);
    delay.delayTime.value = 0.42;

    const fbFilter = this.ctx.createBiquadFilter();
    fbFilter.type = 'lowpass';
    fbFilter.frequency.value = 2100;

    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.36;

    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.42;

    this.bgmDelayInput = this.ctx.createGain();
    this.bgmDelayInput.gain.value = 1.0;

    this.bgmDelayInput.connect(delay);
    delay.connect(fbFilter);
    fbFilter.connect(feedback);
    feedback.connect(delay);
    fbFilter.connect(wetGain);
    wetGain.connect(this.bgmGain);
  }

  startBGM() {
    if (!this.ctx || !this.bgmGain || this._bgmStarted) return;
    this._bgmStarted = true;
    const now = this.ctx.currentTime;
    this._bgmNextTime = now + 0.03;
    this._bgmStep = 0;

    // Smooth 0.35s fade-in so the opening chord is heard clearly right away
    const target = this.bgmEnabled ? 0.85 : 0.0001;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setValueAtTime(Math.max(0.0001, this.bgmGain.gain.value), now);
    this.bgmGain.gain.linearRampToValueAtTime(target, now + 0.35);

    this._scheduleBGM();
    this._bgmTimer = window.setInterval(() => this._scheduleBGM(), 140);
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = Boolean(enabled);
    if (this.bgmGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(Math.max(0.0001, this.bgmGain.gain.value), now);
      this.bgmGain.gain.linearRampToValueAtTime(this.bgmEnabled ? 0.85 : 0.0001, now + 0.35);
    }
    if (this.bgmEnabled && this.ctx) {
      if (!this._bgmStarted) {
        this.startBGM();
      } else {
        this._scheduleBGM();
      }
    }
    return this.bgmEnabled;
  }

  toggleBgm() {
    // If BGM hasn't started yet (first click was on the music button itself), start it instead of turning it off
    if (this.bgmEnabled && !this._bgmStarted) {
      this.init();
      return true;
    }
    return this.setBgmEnabled(!this.bgmEnabled);
  }

  _midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Lookahead scheduler for a warm, dreamy nocturnal piano + pad + celesta BGM.
   * Progression (C major / A minor, ~68 BPM): Fmaj7 -> G6 -> Em7 -> Am9 -> Dm9 -> G13 -> Cmaj9 -> G/B
   */
  _scheduleBGM() {
    if (!this.ctx || !this.bgmEnabled || this.muted || document.hidden) {
      if (this.ctx) this._bgmNextTime = this.ctx.currentTime + 0.08;
      return;
    }
    if (this.ctx.state !== 'running') return;

    const stepDur = 0.44; // ~68 BPM eighth notes
    const chords = [
      { bass: 41, pad: [53, 57, 60, 64], arp: [53, 60, 64, 69, 64, 60, 67, 64], mel: [76, null, 74, null, 72, null, null, 69] }, // Fmaj7
      { bass: 43, pad: [55, 59, 62, 64], arp: [55, 62, 64, 67, 64, 62, 71, 67], mel: [74, null, null, 72, 71, null, 67, null] }, // G6
      { bass: 40, pad: [52, 55, 59, 62], arp: [52, 59, 62, 67, 62, 59, 64, 62], mel: [71, null, 72, null, 74, null, 76, null] }, // Em7
      { bass: 45, pad: [52, 57, 59, 64], arp: [57, 60, 64, 71, 64, 60, 67, 64], mel: [72, null, null, 71, 69, null, null, null] }, // Am9
      { bass: 50, pad: [53, 57, 60, 64], arp: [50, 57, 60, 64, 60, 57, 65, 64], mel: [69, null, 72, null, 76, null, 74, null] }, // Dm9
      { bass: 43, pad: [53, 59, 62, 64], arp: [55, 59, 64, 69, 64, 59, 67, 62], mel: [74, null, 72, null, 71, null, 69, null] }, // G13
      { bass: 48, pad: [52, 55, 59, 62], arp: [48, 55, 59, 62, 64, 62, 59, 55], mel: [72, null, null, 74, 76, null, null, null] }, // Cmaj9
      { bass: 47, pad: [50, 55, 59, 62], arp: [47, 55, 59, 62, 67, 62, 59, 55], mel: [74, null, null, 72, 71, null, 69, null] }, // G/B
    ];

    const lookAhead = 0.30;
    const now = this.ctx.currentTime;
    if (this._bgmNextTime < now - 0.5) {
      this._bgmNextTime = now + 0.03;
    }

    while (this._bgmNextTime < now + lookAhead) {
      const chordIdx = Math.floor(this._bgmStep / 8) % chords.length;
      const beatInBar = this._bgmStep % 8;
      const chord = chords[chordIdx];
      const t = this._bgmNextTime;

      // 1. Warm velvet pad on beat 0 of every bar
      if (beatInBar === 0) {
        this._playPadVoice(this._midiToFreq(chord.bass), t, stepDur * 8.2, 0.22, 0);
        chord.pad.forEach((m, i) => {
          const pan = -0.35 + (i / (chord.pad.length - 1)) * 0.7;
          this._playPadVoice(this._midiToFreq(m), t, stepDur * 8.2, 0.11, pan);
        });
      }

      // 2. Soft felt piano arpeggio (clear, warm, audible on laptop & mobile speakers)
      const arpNote = chord.arp[beatInBar];
      if (arpNote) {
        const vel = beatInBar === 0 ? 0.28 : beatInBar % 2 === 0 ? 0.22 : 0.17;
        const pan = ((beatInBar % 4) - 1.5) * 0.14;
        this._playFeltPiano(this._midiToFreq(arpNote), t, 2.2, vel, pan);
      }

      // 3. Delicate starlight celesta melody
      const melNote = chord.mel[beatInBar];
      if (melNote) {
        const octaveLift = this._bgmPhrase % 2 === 1 && beatInBar === 4 ? 12 : 0;
        const pan = (beatInBar - 3.5) * 0.08;
        this._playCelesta(this._midiToFreq(melNote + octaveLift), t + 0.015, 2.5, 0.18, pan);
      }

      this._bgmStep++;
      if (this._bgmStep >= chords.length * 8) {
        this._bgmStep = 0;
        this._bgmPhrase++;
      }
      this._bgmNextTime += stepDur;
    }
  }

  _createBgmPanner(pan = 0) {
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-0.6, Math.min(0.6, pan));
      p.connect(this.bgmGain);
      return p;
    }
    return this.bgmGain;
  }

  _playPadVoice(freq, startTime, duration, volume, pan = 0) {
    const out = this._createBgmPanner(pan);
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.0025, startTime); // subtle warm chorus detune

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(880, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.75);
    gain.gain.setValueAtTime(volume * 0.88, startTime + duration - 1.0);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const mix2 = this.ctx.createGain();
    mix2.gain.value = 0.28;

    osc.connect(filter);
    osc2.connect(mix2);
    mix2.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    osc.start(startTime);
    osc2.start(startTime);
    osc.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
  }

  _playFeltPiano(freq, startTime, duration, volume, pan = 0) {
    const out = this._createBgmPanner(pan);
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const overtoneGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, startTime);
    overtoneGain.gain.setValueAtTime(0.28, startTime);
    overtoneGain.gain.exponentialRampToValueAtTime(0.02, startTime + 0.65);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, startTime);
    filter.frequency.exponentialRampToValueAtTime(680, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    if (this.bgmDelayInput) {
      gain.connect(this.bgmDelayInput);
    }

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + duration + 0.05);
    overtone.stop(startTime + duration + 0.05);
  }

  _playCelesta(freq, startTime, duration, volume, pan = 0) {
    const out = this._createBgmPanner(pan);
    const osc = this.ctx.createOscillator();
    const shimmer = this.ctx.createOscillator();
    const shimmerGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(freq * 3, startTime);
    shimmerGain.gain.setValueAtTime(0.08, startTime);
    shimmerGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(gain);
    gain.connect(out);
    if (this.bgmDelayInput) {
      gain.connect(this.bgmDelayInput);
    }

    osc.start(startTime);
    shimmer.start(startTime);
    osc.stop(startTime + duration + 0.05);
    shimmer.stop(startTime + duration + 0.05);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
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
