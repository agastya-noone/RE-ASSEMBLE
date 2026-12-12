import type { GameSettings } from './types';

export type MusicMood =
  | 'menu'
  | 'awakening'
  | 'past'
  | 'railway'
  | 'railway-restored'
  | 'substation'
  | 'substation-powered'
  | 'origin'
  | 'restore'
  | 'destroy';

const MUSIC_PROFILES: Record<MusicMood, { notes: number[]; drone: [number, number]; filter: number; tempo: number }> = {
  menu: { notes: [146.83, 220, 293.66, 220], drone: [55, 82.41], filter: 300, tempo: 3600 },
  awakening: { notes: [110, 164.81, 220, 164.81], drone: [55, 82.41], filter: 250, tempo: 4200 },
  past: { notes: [130.81, 196, 261.63, 196], drone: [65.41, 98], filter: 380, tempo: 3500 },
  railway: { notes: [130.81, 196, 261.63, 329.63], drone: [65.41, 98], filter: 420, tempo: 3200 },
  'railway-restored': { notes: [146.83, 220, 293.66, 369.99], drone: [73.42, 110], filter: 520, tempo: 2900 },
  substation: { notes: [92.5, 138.59, 185, 277.18], drone: [46.25, 69.3], filter: 310, tempo: 3400 },
  'substation-powered': { notes: [123.47, 185, 246.94, 311.13], drone: [61.74, 92.5], filter: 540, tempo: 2750 },
  origin: { notes: [98, 146.83, 196, 293.66], drone: [49, 73.42], filter: 440, tempo: 3300 },
  restore: { notes: [110, 164.81, 220, 329.63, 261.63], drone: [55, 82.41], filter: 620, tempo: 2600 },
  destroy: { notes: [130.81, 196, 261.63, 392, 329.63], drone: [65.41, 98], filter: 520, tempo: 3000 },
};

export class SoundEffects {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private effectsBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private ambienceNodes: AudioNode[] = [];
  private ambienceRunning = false;
  private musicMood: MusicMood = 'menu';
  private musicStep = 0;
  private musicTimer: number | null = null;
  private readonly musicPhraseSources = new Set<OscillatorNode>();
  private lastVibrationAt = 0;

  public settings: Pick<GameSettings, 'soundEnabled' | 'soundVolume' | 'musicEnabled' | 'effectsEnabled' | 'musicVolume' | 'effectsVolume' | 'vibrationEnabled'> = {
    soundEnabled: true,
    soundVolume: 0.75,
    musicEnabled: true,
    effectsEnabled: true,
    musicVolume: 0.55,
    effectsVolume: 0.8,
    vibrationEnabled: true,
  };

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.effectsBus = this.ctx.createGain();
        this.musicBus = this.ctx.createGain();
        this.effectsBus.connect(this.masterGain);
        this.musicBus.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.applyLevels();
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
    if (!this.settings.soundEnabled || !this.settings.effectsEnabled || this.settings.effectsVolume <= 0.005) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      fn(ctx);
    } catch {
      // Ignore Web Audio sandbox/autoplay restrictions silently
    }
  }

  private gainLevel(base: number): number {
    return Math.max(0.0001, base * this.settings.effectsVolume);
  }

  private applyLevels() {
    try {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.masterGain?.gain.setTargetAtTime(
        this.settings.soundEnabled ? this.settings.soundVolume : 0,
        now,
        0.08
      );
      this.effectsBus?.gain.setTargetAtTime(this.settings.effectsEnabled ? 1 : 0, now, 0.08);
      this.musicBus?.gain.setTargetAtTime(
        this.settings.musicEnabled ? this.settings.musicVolume : 0,
        now,
        0.35
      );
      if (this.ambienceGain) {
        this.ambienceGain.gain.setTargetAtTime(0.035, now, 0.6);
      }
    } catch {
      console.warn('[RE:ASSEMBLE] Audio levels could not be updated.');
    }
  }

  private shouldRunMusic(): boolean {
    return this.settings.soundEnabled && this.settings.musicEnabled && this.settings.musicVolume > 0.005;
  }

  private disconnectWhenEnded(sources: AudioScheduledSourceNode[], nodes: AudioNode[]) {
    let remaining = sources.length;
    if (remaining === 0) return;
    const cleanup = () => {
      remaining -= 1;
      if (remaining > 0) return;
      for (const node of [...sources, ...nodes]) {
        try {
          node.disconnect();
        } catch {
          // A node may already be disconnected by browser shutdown.
        }
      }
    };
    for (const source of sources) {
      source.addEventListener('ended', cleanup, { once: true });
    }
  }

  public syncSettings(settings: GameSettings) {
    const wasMusicEnabled = this.shouldRunMusic();
    this.settings = {
      soundEnabled: settings.soundEnabled,
      soundVolume: settings.soundVolume,
      musicEnabled: settings.musicEnabled,
      effectsEnabled: settings.effectsEnabled,
      musicVolume: settings.musicVolume,
      effectsVolume: settings.effectsVolume,
      vibrationEnabled: settings.vibrationEnabled,
    };
    if (this.settings.soundEnabled && (this.settings.musicEnabled || this.settings.effectsEnabled)) {
      this.ensureContext();
    }
    this.applyLevels();
    if (!this.shouldRunMusic()) {
      this.stopAmbience();
    } else if (!wasMusicEnabled || !this.ambienceRunning) {
      this.startMusic(this.musicMood);
    }
  }

  public startMusic(mood: MusicMood) {
    if (!this.shouldRunMusic()) {
      this.musicMood = mood;
      this.stopAmbience();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.musicBus) {
      this.musicMood = mood;
      return;
    }
    if (!this.ambienceRunning) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = MUSIC_PROFILES[mood].filter;

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      droneGain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 2.5);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.value = MUSIC_PROFILES[mood].drone[0];
      osc2.frequency.value = MUSIC_PROFILES[mood].drone[1];
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.18;

      if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
        const bufferSize = ctx.sampleRate * 2;
        this.noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const noiseData = this.noiseBuffer.getChannelData(0);
        let previous = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          noiseData[i] = (previous + 0.02 * white) / 1.02;
          previous = noiseData[i];
        }
      }
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.18;

      osc1.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);
      noise.connect(noiseGain);
      noiseGain.connect(filter);
      filter.connect(droneGain);
      droneGain.connect(this.musicBus);
      osc1.start();
      osc2.start();
      noise.start();

      this.ambienceGain = droneGain;
      this.ambienceFilter = filter;
      this.droneOsc1 = osc1;
      this.droneOsc2 = osc2;
      this.noiseSource = noise;
      this.ambienceNodes = [filter, droneGain, osc1, osc2, osc2Gain, noise, noiseGain];
      this.ambienceRunning = true;
      this.applyLevels();
    }
    this.setMusicMood(mood);
  }

  public startAmbience(mood: 'present' | 'past' | 'origin' = 'present') {
    this.startMusic(mood === 'present' ? 'awakening' : mood);
  }

  public setAmbienceMood(mood: 'present' | 'past' | 'origin') {
    const nextMood: MusicMood = mood === 'present'
      ? this.musicMood === 'railway' || this.musicMood === 'railway-restored' ||
        this.musicMood === 'substation' || this.musicMood === 'substation-powered'
        ? this.musicMood
        : 'awakening'
      : mood;
    this.setMusicMood(nextMood);
  }

  public setMusicMood(mood: MusicMood) {
    if (!this.shouldRunMusic()) {
      this.musicMood = mood;
      this.stopAmbience();
      return;
    }
    if (mood === this.musicMood && this.ambienceRunning && this.musicTimer !== null) return;
    this.musicMood = mood;
    if (!this.ctx || !this.ambienceRunning || !this.droneOsc1 || !this.droneOsc2 || !this.ambienceFilter) {
      return;
    }
    try {
      const now = this.ctx.currentTime;
      const profile = MUSIC_PROFILES[mood];
      this.droneOsc1.frequency.setTargetAtTime(profile.drone[0], now, 1.4);
      this.droneOsc2.frequency.setTargetAtTime(profile.drone[1], now, 1.4);
      this.ambienceFilter.frequency.setTargetAtTime(profile.filter, now, 1.6);
      if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
      this.musicTimer = window.setInterval(() => this.playMusicPhrase(), profile.tempo);
      this.playMusicPhrase();
    } catch {
      console.warn('[RE:ASSEMBLE] Music transition could not be scheduled.');
    }
  }

  private playMusicPhrase() {
    const ctx = this.ctx;
    if (!this.shouldRunMusic() || !ctx || ctx.state !== 'running' || !this.musicBus) return;
    const profile = MUSIC_PROFILES[this.musicMood];
    const now = ctx.currentTime;
    const root = profile.notes[this.musicStep % profile.notes.length] ?? profile.notes[0] ?? 110;
    const chord = [root, root * 1.5, root * 2];
    chord.forEach((frequency, index) => {
      const start = now + index * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = index === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.028 / (index + 1), start + 0.45);
      gain.gain.setTargetAtTime(0.0001, start + 1.2, 0.65);
      osc.connect(gain);
      gain.connect(this.musicBus!);
      this.musicPhraseSources.add(osc);
      osc.start(start);
      osc.stop(start + 3.8);
      osc.onended = () => {
        this.musicPhraseSources.delete(osc);
        osc.disconnect();
        gain.disconnect();
      };
    });
    this.musicStep += 1;
  }

  public stopAmbience() {
    if (!this.ambienceRunning && this.musicTimer === null && this.ambienceNodes.length === 0) return;
    this.ambienceRunning = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    for (const source of [this.droneOsc1, this.droneOsc2, this.noiseSource]) {
      try {
        source?.stop();
      } catch {
        // A source may already be stopped by browser shutdown.
      }
    }
    for (const source of this.musicPhraseSources) {
      try {
        source.stop();
      } catch {
        // A scheduled phrase may already have ended.
      }
    }
    this.musicPhraseSources.clear();
    for (const node of this.ambienceNodes) {
      try {
        node.disconnect();
      } catch {
        // A node may already be disconnected by browser shutdown.
      }
    }
    this.ambienceNodes = [];
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.noiseSource = null;
    this.ambienceFilter = null;
    this.ambienceGain = null;
  }

  public vibrate(kind: 'interaction' | 'pickup' | 'magnet' | 'chrono' | 'puzzle' | 'checkpoint' | 'story') {
    if (!this.settings.vibrationEnabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    const now = performance.now();
    if (now - this.lastVibrationAt < 140) return;
    const patterns: Record<typeof kind, number | number[]> = {
      interaction: 12,
      pickup: 22,
      magnet: 14,
      chrono: [12, 24, 12],
      puzzle: [18, 30, 22],
      checkpoint: [24, 35, 24],
      story: [12, 28, 16],
    };
    try {
      if (navigator.vibrate(patterns[kind])) this.lastVibrationAt = now;
    } catch {
      // Vibration is optional and may be denied by the browser or device.
    }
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
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([osc], [gain]);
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
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([osc], [gain]);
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
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([osc], [gain]);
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
        gain.connect(this.effectsBus!);
        this.disconnectWhenEnded([osc], [gain]);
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
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([osc, osc2], [gain]);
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
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([osc], [gain]);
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
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([osc, osc2], [filter, gain]);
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
        gain.connect(this.effectsBus!);
        this.disconnectWhenEnded([osc], [gain]);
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
        gain.connect(this.effectsBus!);
        this.disconnectWhenEnded([osc], [gain]);
        osc.start(t);
        osc.stop(t + 0.44);
      });
    });
  }

  public playEndingTheme(choice: 'restore' | 'destroy') {
    this.startMusic(choice);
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
        gain.connect(this.effectsBus!);
        this.disconnectWhenEnded([osc], [gain]);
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
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([osc], [gain]);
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
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([osc], [gain]);
      osc.start(now);
      osc.stop(now + 0.06);
    });
  }

  public dispose() {
    this.stopAmbience();
    this.noiseBuffer = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
