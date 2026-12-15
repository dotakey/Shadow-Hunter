import { AbilityId } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicEnabled = true;
  private sfxEnabled = true;
  private alertTension = 0; // 0 calm .. 1 alert
  private stepIndex = 0;
  private musicTimer: number | null = null;
  private unlocked = false;

  setPreferences(music: boolean, sfx: boolean): void {
    this.musicEnabled = music;
    this.sfxEnabled = sfx;
    this.syncGains();
  }

  getPreferences() {
    return { music: this.musicEnabled, sfx: this.sfxEnabled };
  }

  setAlertTension(tension: number): void {
    this.alertTension = Math.max(0, Math.min(1, tension));
  }

  unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 6;
    comp.connect(this.ctx.destination);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.8;
    this.masterGain.connect(comp);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicEnabled ? 0.14 : 0;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxEnabled ? 0.38 : 0;
    this.sfxGain.connect(this.masterGain);

    // Pre-generate short white noise buffer for footsteps, whooshes, hi-hats
    const len = this.ctx.sampleRate * 0.5;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.unlocked = true;
    this.startMusicLoop();
  }

  private syncGains(): void {
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.14 : 0, now, 0.12);
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.38 : 0, now, 0.06);
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    // Sleek D minor cyberpunk stealth bassline (MIDI note numbers)
    const bassPattern = [
      38, 0, 38, 41, 0, 38, 45, 0,
      36, 0, 36, 40, 0, 34, 41, 43,
      38, 0, 45, 0, 41, 0, 38, 36,
      33, 0, 36, 0, 40, 41, 40, 0,
    ];
    const leadPattern = [
      62, 0, 0, 65, 0, 0, 69, 0,
      0, 0, 67, 0, 65, 0, 64, 0,
      62, 0, 0, 69, 0, 0, 72, 0,
      69, 0, 67, 0, 64, 0, 0, 0,
    ];

    const stepMs = 280;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || !this.musicEnabled || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const idx = this.stepIndex % bassPattern.length;
      const bassNote = bassPattern[idx];
      const tension = this.alertTension;

      if (bassNote > 0) {
        const freq = 440 * Math.pow(2, (bassNote - 69) / 12);
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(260 + tension * 540, now);
        filter.frequency.exponentialRampToValueAtTime(120 + tension * 180, now + 0.16);

        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.16 + tension * 0.05, now + 0.02);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.19);
      }

      // Soft nocturnal pad chord swell every 8 steps
      if (idx % 8 === 0) {
        const chord = idx < 16 ? [50, 57, 62] : [48, 55, 60];
        for (const n of chord) {
          const osc = this.ctx.createOscillator();
          const env = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(440 * Math.pow(2, (n - 69) / 12), now);
          env.gain.setValueAtTime(0.0008, now);
          env.gain.linearRampToValueAtTime(0.055, now + 0.45);
          env.gain.exponentialRampToValueAtTime(0.0008, now + 1.55);
          osc.connect(env);
          env.connect(this.musicGain);
          osc.start(now);
          osc.stop(now + 1.6);
        }
      }

      // Sparse crystalline neon pluck
      const leadNote = leadPattern[idx];
      if (leadNote > 0 && (this.stepIndex % 64 >= 16 || tension > 0.25)) {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440 * Math.pow(2, (leadNote - 69) / 12), now);
        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.065 + tension * 0.04, now + 0.01);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(env);
        env.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.3);
      }

      // Crisp stealth pulse kick & whisper hat
      if (idx % 4 === 0) {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(92 + tension * 22, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.11);
        env.gain.setValueAtTime(0.24 + tension * 0.14, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(env);
        env.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.13);
      } else if (idx % 2 === 1 && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6500;
        const env = this.ctx.createGain();
        env.gain.setValueAtTime(0.022 + tension * 0.032, now);
        env.gain.exponentialRampToValueAtTime(0.0008, now + 0.035);
        src.connect(hp);
        hp.connect(env);
        env.connect(this.musicGain);
        src.start(now);
        src.stop(now + 0.04);
      }

      this.stepIndex++;
    }, stepMs);
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    }
    env.gain.setValueAtTime(0.0008, t);
    env.gain.linearRampToValueAtTime(volume, t + Math.min(0.014, duration * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noiseBurst(duration: number, filterFreq: number, filterType: BiquadFilterType, volume: number): void {
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, t);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(volume, t);
    env.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    src.connect(flt);
    flt.connect(env);
    env.connect(this.sfxGain);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  playClick(): void {
    this.unlock();
    this.tone(580, 820, 0.055, 'triangle', 0.16);
  }

  playTapMove(): void {
    this.unlock();
    this.tone(520, 760, 0.07, 'sine', 0.1);
  }

  playFootstep(hidden: boolean): void {
    const vol = hidden ? 0.04 : 0.09;
    const pitch = hidden ? 110 : 145 + Math.random() * 28;
    this.tone(pitch, 68, 0.045, 'sine', vol);
    this.noiseBurst(0.032, hidden ? 700 : 1350, 'bandpass', vol * 0.45);
  }

  playHideToggle(entering: boolean): void {
    if (entering) {
      this.tone(360, 210, 0.13, 'sine', 0.14);
      this.noiseBurst(0.11, 900, 'lowpass', 0.1);
    } else {
      this.tone(240, 410, 0.1, 'sine', 0.1);
    }
  }

  playTakedown(combo: number, silent: boolean): void {
    const pitchBoost = Math.pow(1.085, Math.min(combo - 1, 7));
    // Airy blink slash whoosh
    this.noiseBurst(0.13, 2100 * pitchBoost, 'bandpass', 0.28);
    // Punchy low snap
    this.tone(175, 48, 0.15, 'triangle', 0.4);
    // Crisp arcade harmonic chime
    this.tone(420 * pitchBoost, 860 * pitchBoost, 0.12, 'sine', 0.22, 0.01);
    if (silent) {
      this.tone(660 * pitchBoost, 990 * pitchBoost, 0.16, 'triangle', 0.16, 0.045);
    }
  }

  playShieldBlock(): void {
    this.tone(180, 90, 0.16, 'triangle', 0.22);
  }

  playSuspicious(): void {
    this.tone(420, 560, 0.13, 'sine', 0.16);
  }

  playAlert(): void {
    this.tone(520, 390, 0.16, 'triangle', 0.16);
    this.tone(390, 260, 0.22, 'sine', 0.12, 0.08);
  }

  playLaser(): void {
    this.tone(420, 180, 0.1, 'triangle', 0.12);
  }

  playPlayerHit(): void {
    this.tone(160, 70, 0.2, 'triangle', 0.22);
    this.noiseBurst(0.15, 680, 'lowpass', 0.25);
  }

  playAbility(id: AbilityId): void {
    if (id === 'blink') {
      this.noiseBurst(0.14, 2800, 'bandpass', 0.26);
      this.tone(320, 1120, 0.16, 'sine', 0.25);
    } else if (id === 'cloak') {
      this.tone(680, 260, 0.3, 'sine', 0.2);
      this.tone(980, 420, 0.28, 'triangle', 0.14, 0.04);
    } else if (id === 'emp') {
      this.tone(260, 46, 0.42, 'sawtooth', 0.34);
      this.tone(1280, 220, 0.34, 'sine', 0.22);
      this.noiseBurst(0.24, 3400, 'highpass', 0.18);
    } else if (id === 'decoy') {
      this.tone(500, 880, 0.14, 'triangle', 0.2);
      this.tone(740, 1180, 0.18, 'sine', 0.16, 0.09);
    } else {
      this.tone(180, 620, 0.32, 'sawtooth', 0.24);
      this.tone(540, 1080, 0.28, 'triangle', 0.2, 0.07);
    }
  }

  playCoin(): void {
    const jitter = 0.96 + Math.random() * 0.09;
    this.tone(988 * jitter, 1318 * jitter, 0.11, 'sine', 0.14);
  }

  playGem(): void {
    this.tone(1174, 1568, 0.14, 'triangle', 0.18);
    this.tone(1760, 2093, 0.18, 'sine', 0.15, 0.055);
  }

  playPickupItem(): void {
    this.tone(523, 659, 0.1, 'triangle', 0.2);
    this.tone(659, 988, 0.14, 'sine', 0.22, 0.08);
  }

  playDoorOpen(): void {
    this.tone(140, 290, 0.28, 'triangle', 0.22);
    this.noiseBurst(0.22, 1100, 'bandpass', 0.12);
  }

  playReward(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone(f, f * 1.01, 0.22, 'triangle', 0.2, i * 0.075);
    });
  }

  playChestShake(): void {
    this.tone(240, 320, 0.09, 'triangle', 0.16);
    this.tone(290, 390, 0.09, 'triangle', 0.16, 0.14);
    this.tone(360, 480, 0.1, 'triangle', 0.18, 0.28);
    this.tone(440, 620, 0.12, 'triangle', 0.2, 0.42);
  }

  playVictory(): void {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone(f, f, 0.34, i === 4 ? 'sine' : 'triangle', 0.22, i * 0.09);
    });
  }

  playDefeat(): void {
    const notes = [330, 293.66, 246.94, 185];
    notes.forEach((f, i) => {
      this.tone(f, f * 0.94, 0.28, 'sawtooth', 0.15, i * 0.12);
    });
  }
}

export const sound = new SoundEngine();
