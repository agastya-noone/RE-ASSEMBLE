export class SoundEffects {
  private ctx: AudioContext | null = null;
  private ambienceGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private ambienceRunning = false;

  public enabled = true;
  public volume = 0.75;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.volume <= 0.005) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private safePlay(fn: (ctx: AudioContext) => void) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      fn(ctx);
    } catch {
      // Ignore Web Audio sandbox/autoplay restrictions silently
    }
  }

  private gainLevel(base: number): number {
    return Math.max(0.0001, base * this.volume);
  }

  public syncSettings(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = volume;
    try {
      if (this.ambienceGain && this.ctx) {
        const target = enabled ? Math.max(0.0001, 0.032 * volume) : 0.0001;
        this.ambienceGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
      }
      if (!enabled) {
        this.stopAmbience();
      }
    } catch {
      // Ignore audio state errors
    }
  }

  public startAmbience(mood: 'present' | 'past' | 'origin' = 'present') {
    this.safePlay((ctx) => {
      if (!this.ambienceRunning) {
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        masterGain.gain.linearRampToValueAtTime(this.gainLevel(0.03), ctx.currentTime + 1.2);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(240, ctx.currentTime);

        // Subtle low sub-harmonic industrial resonance
        const osc1 = ctx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(55, ctx.currentTime);

        const osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(82.41, ctx.currentTime);
        const osc2Gain = ctx.createGain();
        osc2Gain.gain.value = 0.25;

        // Soft filtered wind / hall air texture
        const bufferSize = ctx.sampleRate * 2;
        const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuf.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
        }
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuf;
        noise.loop = true;
        const noiseGain = ctx.createGain();
        noiseGain.gain.value = 0.38;

        osc1.connect(filter);
        osc2.connect(osc2Gain);
        osc2Gain.connect(filter);
        noise.connect(noiseGain);
        noiseGain.connect(filter);
        filter.connect(masterGain);
        masterGain.connect(ctx.destination);

        osc1.start();
        osc2.start();
        noise.start();

        this.ambienceGain = masterGain;
        this.ambienceFilter = filter;
        this.droneOsc1 = osc1;
        this.droneOsc2 = osc2;
        this.noiseSource = noise;
        this.ambienceRunning = true;
      }

      this.setAmbienceMood(mood);
    });
  }

  public setAmbienceMood(mood: 'present' | 'past' | 'origin') {
    if (!this.ctx || !this.ambienceRunning || !this.droneOsc1 || !this.droneOsc2 || !this.ambienceFilter) {
      return;
    }
    try {
      const now = this.ctx.currentTime;
      if (mood === 'past') {
        this.droneOsc1.frequency.setTargetAtTime(65.41, now, 0.35);
        this.droneOsc2.frequency.setTargetAtTime(98.0, now, 0.35);
        this.ambienceFilter.frequency.setTargetAtTime(360, now, 0.35);
      } else if (mood === 'origin') {
        this.droneOsc1.frequency.setTargetAtTime(49.0, now, 0.5);
        this.droneOsc2.frequency.setTargetAtTime(73.42, now, 0.5);
        this.ambienceFilter.frequency.setTargetAtTime(420, now, 0.5);
      } else {
        this.droneOsc1.frequency.setTargetAtTime(55.0, now, 0.35);
        this.droneOsc2.frequency.setTargetAtTime(82.41, now, 0.35);
        this.ambienceFilter.frequency.setTargetAtTime(240, now, 0.35);
      }
    } catch {
      // Ignore audio mood errors
    }
  }

  public stopAmbience() {
    if (!this.ambienceRunning) return;
    this.ambienceRunning = false;
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      this.noiseSource?.stop();
      this.ambienceGain?.disconnect();
    } catch {
      // Ignore already stopped audio nodes
    }
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.noiseSource = null;
    this.ambienceFilter = null;
    this.ambienceGain = null;
  }

  public playStep(pitchShift = 1) {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(115 * pitchShift, now);
      osc.frequency.exponentialRampToValueAtTime(52 * pitchShift, now + 0.055);

      gain.gain.setValueAtTime(this.gainLevel(0.055), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    });
  }

  public playJump() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.14);

      gain.gain.setValueAtTime(this.gainLevel(0.08), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    });
  }

  public playLand() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);

      gain.gain.setValueAtTime(this.gainLevel(0.095), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    });
  }

  public playInteract() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = now + idx * 0.055;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(this.gainLevel(0.075), start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.24);
      });
    });
  }

  public playChronoShift(toPast: boolean) {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'sine';

      if (toPast) {
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.48);
        osc2.frequency.setValueAtTime(640, now);
        osc2.frequency.exponentialRampToValueAtTime(220, now + 0.48);
      } else {
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(390, now + 0.44);
        osc2.frequency.setValueAtTime(250, now);
        osc2.frequency.exponentialRampToValueAtTime(780, now + 0.44);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.gainLevel(0.08), now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.55);
      osc2.stop(now + 0.55);
    });
  }

  public playMagnetGrab(grab: boolean) {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(grab ? 160 : 320, now);
      osc.frequency.exponentialRampToValueAtTime(grab ? 360 : 140, now + 0.14);

      gain.gain.setValueAtTime(this.gainLevel(0.08), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    });
  }

  public playMachineStartup() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(65, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.72);
      osc2.frequency.setValueAtTime(130, now);
      osc2.frequency.exponentialRampToValueAtTime(420, now + 0.72);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.gainLevel(0.095), now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.9);
      osc2.stop(now + 0.9);
    });
  }

  public playElectricalSurge() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const notes = [240, 480, 720, 960];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const t = now + idx * 0.045;
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.15, t + 0.08);
        gain.gain.setValueAtTime(this.gainLevel(0.045), t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
      });
    });
  }

  public playPuzzleSolved() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const chord = [440, 554.37, 659.25, 880];
      chord.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.08;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(this.gainLevel(0.085), t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.44);
      });
    });
  }

  public playEndingTheme(choice: 'restore' | 'destroy') {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const chord =
        choice === 'restore'
          ? [220, 329.63, 440, 554.37, 659.25]
          : [261.63, 329.63, 392.0, 523.25];
      chord.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.18;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(this.gainLevel(0.075), t + 0.16);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 2.5);
      });
    });
  }

  public playTutorialAdvance() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      [587.33, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.065;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(this.gainLevel(0.07), t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    });
  }

  public playIntroPulse(step: number) {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const freqs = [196, 220, 261.63];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[step % freqs.length], now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.gainLevel(0.06), now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.15);
    });
  }

  public playMenuClick() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.05);
      gain.gain.setValueAtTime(this.gainLevel(0.05), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    });
  }

  public dispose() {
    this.stopAmbience();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
