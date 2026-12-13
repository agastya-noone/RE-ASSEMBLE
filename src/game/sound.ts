import type { GameSettings } from './types';

export type MusicMood =
  | 'menu'
  | 'awakening'
  | 'past'
  | 'railway'
  | 'railway-restored'
  | 'substation'
  | 'substation-powered'
  | 'fractured'
  | 'fractured-stabilized'
  | 'beyond-walls'
  | 'beyond-walls-restored'
  | 'origin'
  | 'restore'
  | 'destroy';

const BACKGROUND_MUSIC_URL = '/audio/reassemble-theme.mp3';

export class SoundEffects {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private effectsBus: GainNode | null = null;
  private musicElement: HTMLAudioElement | null = null;
  private musicPlayPending = false;
  private musicRetryListening = false;
  private musicMood: MusicMood = 'menu';
  private introVideo: HTMLVideoElement | null = null;
  private musicRequested = false;
  private lastVibrationAt = 0;
  private readonly retryMusicPlayback = () => {
    if (this.shouldRunMusic()) this.tryPlayMusic();
  };
  private readonly handleMusicError = () => {
    const error = this.musicElement?.error;
    console.error('[RE:ASSEMBLE] Background music failed to load or decode.', {
      code: error?.code,
      source: this.musicElement?.currentSrc || BACKGROUND_MUSIC_URL,
    });
  };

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
        this.effectsBus.connect(this.masterGain);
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
    this.updateMusicVolume();
    this.updateIntroVideoVolume();
    try {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.masterGain?.gain.setTargetAtTime(
        this.settings.soundEnabled ? this.settings.soundVolume : 0,
        now,
        0.08
      );
      this.effectsBus?.gain.setTargetAtTime(this.settings.effectsEnabled ? 1 : 0, now, 0.08);
    } catch {
      console.error('[RE:ASSEMBLE] Sound-effect audio levels could not be updated.');
    }
  }

  private shouldRunMusic(): boolean {
    return (
      this.settings.soundEnabled &&
      this.settings.musicEnabled &&
      this.settings.soundVolume > 0.005 &&
      this.settings.musicVolume > 0.005
    );
  }

  private updateMusicVolume() {
    if (!this.musicElement) return;
    this.musicElement.volume =
      this.settings.soundEnabled && this.settings.musicEnabled
        ? Math.max(0, Math.min(1, this.settings.soundVolume * this.settings.musicVolume))
        : 0;
  }

  private updateIntroVideoVolume() {
    if (!this.introVideo) return;
    this.introVideo.volume = this.settings.soundEnabled ? this.settings.soundVolume : 0;
  }

  private ensureMusicElement(): HTMLAudioElement | null {
    if (this.musicElement) return this.musicElement;
    if (typeof Audio === 'undefined') {
      console.error('[RE:ASSEMBLE] HTML audio playback is unavailable in this browser.');
      return null;
    }

    this.musicElement = new Audio(BACKGROUND_MUSIC_URL);
    this.musicElement.loop = true;
    this.musicElement.preload = 'none';
    this.musicElement.addEventListener('error', this.handleMusicError);
    this.updateMusicVolume();
    return this.musicElement;
  }

  private installMusicRetryListeners() {
    if (this.musicRetryListening || typeof window === 'undefined') return;
    this.musicRetryListening = true;
    window.addEventListener('pointerdown', this.retryMusicPlayback, { capture: true, passive: true });
    window.addEventListener('keydown', this.retryMusicPlayback, { capture: true });
    window.addEventListener('touchstart', this.retryMusicPlayback, { capture: true, passive: true });
  }

  private removeMusicRetryListeners() {
    if (!this.musicRetryListening || typeof window === 'undefined') return;
    this.musicRetryListening = false;
    window.removeEventListener('pointerdown', this.retryMusicPlayback, true);
    window.removeEventListener('keydown', this.retryMusicPlayback, true);
    window.removeEventListener('touchstart', this.retryMusicPlayback, true);
  }

  private tryPlayMusic() {
    const music = this.ensureMusicElement();
    if (!music || !this.shouldRunMusic()) {
      music?.pause();
      return;
    }
    this.updateMusicVolume();
    if (!music.paused || this.musicPlayPending) return;

    const handleFailure = (error: unknown) => {
      this.musicPlayPending = false;
      if (error instanceof Error && error.name === 'NotAllowedError') {
        this.installMusicRetryListeners();
        return;
      }
      console.error('[RE:ASSEMBLE] Background music playback could not start.', error);
    };

    try {
      this.musicPlayPending = true;
      void music.play().then(
        () => {
          this.musicPlayPending = false;
          if (this.musicElement !== music) return;
          if (!this.shouldRunMusic()) music.pause();
          this.removeMusicRetryListeners();
        },
        handleFailure
      );
    } catch (error) {
      handleFailure(error);
    }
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
    this.settings = {
      soundEnabled: settings.soundEnabled,
      soundVolume: settings.soundVolume,
      musicEnabled: settings.musicEnabled,
      effectsEnabled: settings.effectsEnabled,
      musicVolume: settings.musicVolume,
      effectsVolume: settings.effectsVolume,
      vibrationEnabled: settings.vibrationEnabled,
    };
    this.applyLevels();
    if (!this.shouldRunMusic()) {
      this.stopAmbience();
    } else if (this.musicRequested) {
      this.tryPlayMusic();
    }
  }

  public startMusic(mood: MusicMood) {
    this.musicMood = mood;
    this.musicRequested = true;
    if (!this.shouldRunMusic()) {
      this.stopAmbience();
      return;
    }
    this.tryPlayMusic();
  }

  public attachIntroVideo(video: HTMLVideoElement) {
    this.introVideo = video;
    this.updateIntroVideoVolume();
  }

  public detachIntroVideo(video: HTMLVideoElement) {
    if (this.introVideo === video) this.introVideo = null;
  }

  public finishIntroVideo() {
    this.introVideo = null;
  }

  public unlockAudio() {
    this.ensureContext();
    if (this.musicRequested && this.shouldRunMusic()) this.tryPlayMusic();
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
    this.musicMood = mood;
    if (this.shouldRunMusic()) this.startMusic(mood);
    else this.stopAmbience();
  }

  public stopAmbience() {
    this.musicElement?.pause();
  }

  public vibrate(
    kind: 'interaction' | 'pickup' | 'magnet' | 'pulse' | 'scan' | 'anchor' | 'tether' | 'chrono' | 'puzzle' | 'checkpoint' | 'story'
  ) {
    if (!this.settings.vibrationEnabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    const now = performance.now();
    if (now - this.lastVibrationAt < 140) return;
    const patterns: Record<typeof kind, number | number[]> = {
      interaction: 12,
      pickup: 22,
      magnet: 14,
      pulse: [16, 20, 28],
      scan: [10, 18, 14, 18, 20],
      anchor: [18, 22, 32],
      tether: [16, 16, 26],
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

  public playEnergyPulse() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const bass = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      bass.type = 'sine';
      harmonic.type = 'triangle';
      bass.frequency.setValueAtTime(280, now);
      bass.frequency.exponentialRampToValueAtTime(58, now + 0.42);
      harmonic.frequency.setValueAtTime(620, now);
      harmonic.frequency.exponentialRampToValueAtTime(1240, now + 0.18);
      harmonic.frequency.exponentialRampToValueAtTime(340, now + 0.44);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.gainLevel(0.11), now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

      bass.connect(gain);
      harmonic.connect(gain);
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([bass, harmonic], [gain]);
      bass.start(now);
      harmonic.start(now);
      bass.stop(now + 0.5);
      harmonic.stop(now + 0.5);
    });
  }

  public playEnergyPulseUnlock() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(180, now);
      shimmer.frequency.exponentialRampToValueAtTime(680, now + 2.5);
      shimmer.frequency.exponentialRampToValueAtTime(210, now + 4.4);
      shimmerGain.gain.setValueAtTime(0.0001, now);
      shimmerGain.gain.linearRampToValueAtTime(this.gainLevel(0.075), now + 1.8);
      shimmerGain.gain.linearRampToValueAtTime(this.gainLevel(0.11), now + 2.65);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.8);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(this.effectsBus!);
      this.disconnectWhenEnded([shimmer], [shimmerGain]);
      shimmer.start(now);
      shimmer.stop(now + 4.85);
    });
  }

  public playTemporalScanner(hitTarget = false) {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const carrier = ctx.createOscillator();
      const ping = ctx.createOscillator();
      const gain = ctx.createGain();
      carrier.type = 'sine';
      ping.type = 'triangle';

      carrier.frequency.setValueAtTime(340, now);
      carrier.frequency.exponentialRampToValueAtTime(hitTarget ? 1180 : 760, now + 0.34);
      carrier.frequency.exponentialRampToValueAtTime(hitTarget ? 920 : 420, now + 0.56);

      ping.frequency.setValueAtTime(hitTarget ? 880 : 540, now + 0.14);
      ping.frequency.exponentialRampToValueAtTime(hitTarget ? 1480 : 660, now + 0.42);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.gainLevel(0.085), now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

      carrier.connect(gain);
      ping.connect(gain);
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([carrier, ping], [gain]);
      carrier.start(now);
      ping.start(now + 0.14);
      carrier.stop(now + 0.6);
      ping.stop(now + 0.52);
    });
  }

  public playTemporalScannerUnlock() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const notes = [392, 523.25, 659.25, 987.77];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = now + i * 0.18;
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.12, start + 0.45);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(this.gainLevel(0.075), start + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);
        osc.connect(gain);
        gain.connect(this.effectsBus!);
        this.disconnectWhenEnded([osc], [gain]);
        osc.start(start);
        osc.stop(start + 0.76);
      });
    });
  }

  public playTemporalAnchor(lockedTarget = false) {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const base = ctx.createOscillator();
      const lock = ctx.createOscillator();
      const gain = ctx.createGain();
      base.type = 'sine';
      lock.type = 'triangle';
      base.frequency.setValueAtTime(lockedTarget ? 220 : 180, now);
      base.frequency.exponentialRampToValueAtTime(lockedTarget ? 110 : 95, now + 0.36);
      lock.frequency.setValueAtTime(lockedTarget ? 523.25 : 360, now + 0.08);
      lock.frequency.exponentialRampToValueAtTime(lockedTarget ? 783.99 : 290, now + 0.44);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.gainLevel(0.1), now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
      base.connect(gain);
      lock.connect(gain);
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([base, lock], [gain]);
      base.start(now);
      lock.start(now + 0.08);
      base.stop(now + 0.58);
      lock.stop(now + 0.54);
    });
  }

  public playTemporalAnchorExpire() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.38);
      gain.gain.setValueAtTime(this.gainLevel(0.07), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(gain);
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([osc], [gain]);
      osc.start(now);
      osc.stop(now + 0.45);
    });
  }

  public playTemporalAnchorUnlock() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const chord = [261.63, 392.0, 523.25, 783.99];
      chord.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = now + i * 0.22;
        osc.frequency.setValueAtTime(freq * 0.85, start);
        osc.frequency.exponentialRampToValueAtTime(freq, start + 0.55);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(this.gainLevel(0.085), start + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.95);
        osc.connect(gain);
        gain.connect(this.effectsBus!);
        this.disconnectWhenEnded([osc], [gain]);
        osc.start(start);
        osc.stop(start + 1.0);
      });
    });
  }

  public playMagneticTether(locked = true) {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const carrier = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      carrier.type = 'sawtooth';
      harmonic.type = 'sine';
      if (locked) {
        carrier.frequency.setValueAtTime(160, now);
        carrier.frequency.exponentialRampToValueAtTime(520, now + 0.16);
        carrier.frequency.exponentialRampToValueAtTime(340, now + 0.44);
        harmonic.frequency.setValueAtTime(480, now);
        harmonic.frequency.exponentialRampToValueAtTime(960, now + 0.22);
      } else {
        carrier.frequency.setValueAtTime(240, now);
        carrier.frequency.exponentialRampToValueAtTime(130, now + 0.2);
        harmonic.frequency.setValueAtTime(360, now);
        harmonic.frequency.exponentialRampToValueAtTime(190, now + 0.2);
      }
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(locked ? 1600 : 750, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.gainLevel(locked ? 0.095 : 0.055), now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (locked ? 0.48 : 0.24));

      carrier.connect(filter);
      harmonic.connect(filter);
      filter.connect(gain);
      gain.connect(this.effectsBus!);
      this.disconnectWhenEnded([carrier, harmonic], [filter, gain]);
      carrier.start(now);
      harmonic.start(now);
      carrier.stop(now + 0.5);
      harmonic.stop(now + 0.5);
    });
  }

  public playMagneticTetherUnlock() {
    this.safePlay((ctx) => {
      const now = ctx.currentTime;
      const notes = [293.66, 440.0, 587.33, 880.0];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = now + i * 0.2;
        osc.frequency.setValueAtTime(freq * 0.9, start);
        osc.frequency.exponentialRampToValueAtTime(freq, start + 0.45);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(this.gainLevel(0.08), start + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.88);
        osc.connect(gain);
        gain.connect(this.effectsBus!);
        this.disconnectWhenEnded([osc], [gain]);
        osc.start(start);
        osc.stop(start + 0.92);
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
    this.removeMusicRetryListeners();
    this.musicElement?.removeEventListener('error', this.handleMusicError);
    if (this.musicElement) {
      this.musicElement.removeAttribute('src');
      this.musicElement.load();
      this.musicElement = null;
    }
    this.introVideo = null;
    this.musicPlayPending = false;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.effectsBus = null;
  }
}
