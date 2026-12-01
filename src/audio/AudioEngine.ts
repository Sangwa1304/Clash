import { StageId } from '../core/types';

export type SoundEffectId =
  | 'step'
  | 'dash'
  | 'jump'
  | 'land'
  | 'teleport'
  | 'light_hit'
  | 'heavy_hit'
  | 'sword_slash'
  | 'block'
  | 'parry'
  | 'combo'
  | 'knockdown'
  | 'fire'
  | 'lightning'
  | 'magic'
  | 'charge'
  | 'projectile'
  | 'explosion'
  | 'ultimate'
  | 'ui_select'
  | 'ui_confirm'
  | 'ui_nav'
  | 'ui_unlock'
  | 'victory'
  | 'defeat'
  | 'round_start'
  | 'ko';

export type MusicThemeId = 'menu' | StageId;

interface StageMusicProfile {
  bpm: number;
  scale: number[]; // Hz notes
  bassRoot: number;
  wave: OscillatorType;
  intensity: number;
}

const STAGE_MUSIC: Record<MusicThemeId, StageMusicProfile> = {
  menu: {
    bpm: 112,
    scale: [220, 261.63, 293.66, 329.63, 392, 440, 523.25],
    bassRoot: 110,
    wave: 'triangle',
    intensity: 0.65,
  },
  ninja_temple: {
    bpm: 132,
    scale: [293.66, 329.63, 349.23, 440, 466.16, 587.33],
    bassRoot: 146.83,
    wave: 'triangle',
    intensity: 0.85,
  },
  futuristic_city: {
    bpm: 144,
    scale: [261.63, 311.13, 349.23, 392, 466.16, 523.25],
    bassRoot: 130.81,
    wave: 'sawtooth',
    intensity: 0.9,
  },
  burning_volcano: {
    bpm: 150,
    scale: [220, 233.08, 293.66, 329.63, 349.23, 440],
    bassRoot: 110,
    wave: 'sawtooth',
    intensity: 1.0,
  },
  mystic_forest: {
    bpm: 120,
    scale: [246.94, 293.66, 329.63, 369.99, 440, 493.88],
    bassRoot: 123.47,
    wave: 'sine',
    intensity: 0.72,
  },
  celestial_arena: {
    bpm: 136,
    scale: [293.66, 369.99, 440, 493.88, 587.33, 659.25],
    bassRoot: 146.83,
    wave: 'triangle',
    intensity: 0.88,
  },
  shadow_palace: {
    bpm: 140,
    scale: [207.65, 246.94, 277.18, 311.13, 369.99, 415.3],
    bassRoot: 103.83,
    wave: 'sawtooth',
    intensity: 0.95,
  },
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private masterVol = 0.75;
  private musicVol = 0.55;
  private sfxVol = 0.85;

  private currentTheme: MusicThemeId | null = null;
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public setVolumes(master: number, music: number, sfx: number): void {
    this.masterVol = master;
    this.musicVol = music;
    this.sfxVol = sfx;
    this.applyVolumes();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVol * 0.42, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.02);
  }

  public playMusic(theme: MusicThemeId): void {
    if (this.currentTheme === theme && this.musicTimer !== null) return;
    this.stopMusic();
    this.currentTheme = theme;
    this.stepIdx = 0;

    const profile = STAGE_MUSIC[theme];
    const stepMs = (60 / profile.bpm / 2) * 1000;

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.musicGain) return;
      this.triggerMusicStep(profile, this.stepIdx++);
    }, stepMs);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.currentTheme = null;
  }

  private triggerMusicStep(profile: StageMusicProfile, step: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;

    // Taiko kick on beats 0, 4, 6
    if (step % 8 === 0 || step % 8 === 4 || (step % 16 === 14 && profile.intensity > 0.8)) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      gain.gain.setValueAtTime(0.32 * profile.intensity, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    // Snare / hi-hat noise on off-beats
    if (step % 4 === 2 && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 3200;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.08 * profile.intensity, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(now);
      src.stop(now + 0.065);
    }

    // Driving bass pulse
    if (step % 2 === 0) {
      const bassOsc = this.ctx.createOscillator();
      const bassFilter = this.ctx.createBiquadFilter();
      const bassGain = this.ctx.createGain();
      const rootShift = step % 16 >= 12 ? 1.122 : step % 16 >= 8 ? 1.26 : 1;
      bassOsc.type = 'sawtooth';
      bassOsc.frequency.setValueAtTime(profile.bassRoot * rootShift, now);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(420, now);
      bassGain.gain.setValueAtTime(0.14, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(this.musicGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.17);
    }

    // Pentatonic anime lead phrase
    const pattern = [0, -1, 2, 3, -1, 4, 2, 5, 4, -1, 3, 1, 2, -1, 0, -1];
    const noteIndex = pattern[step % pattern.length];
    if (noteIndex >= 0) {
      const freq = profile.scale[noteIndex % profile.scale.length];
      const lead = this.ctx.createOscillator();
      const leadFilter = this.ctx.createBiquadFilter();
      const leadGain = this.ctx.createGain();
      lead.type = profile.wave;
      lead.frequency.setValueAtTime(freq, now);
      leadFilter.type = 'lowpass';
      leadFilter.frequency.setValueAtTime(2200, now);
      leadGain.gain.setValueAtTime(0.09, now);
      leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      lead.connect(leadFilter);
      leadFilter.connect(leadGain);
      leadGain.connect(this.musicGain);
      lead.start(now);
      lead.stop(now + 0.23);
    }
  }

  public playSfx(id: SoundEffectId): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const tone = (
      type: OscillatorType,
      f1: number,
      f2: number,
      dur: number,
      vol: number,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + delay + dur);
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    };

    const noise = (filterType: BiquadFilterType, freq: number, dur: number, vol: number, delay = 0) => {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, now + delay);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      src.start(now + delay);
      src.stop(now + delay + dur + 0.01);
    };

    switch (id) {
      case 'step':
        noise('lowpass', 380, 0.05, 0.14);
        break;
      case 'dash':
        noise('bandpass', 1400, 0.16, 0.34);
        tone('sine', 320, 120, 0.14, 0.15);
        break;
      case 'jump':
        tone('sine', 240, 620, 0.14, 0.22);
        noise('bandpass', 900, 0.08, 0.12);
        break;
      case 'land':
        tone('triangle', 140, 48, 0.09, 0.28);
        noise('lowpass', 500, 0.07, 0.16);
        break;
      case 'teleport':
        noise('highpass', 2400, 0.12, 0.32);
        tone('sine', 960, 260, 0.16, 0.28);
        tone('triangle', 520, 1480, 0.14, 0.16, 0.03);
        break;
      case 'sword_slash':
        noise('bandpass', 2800, 0.12, 0.35);
        tone('sawtooth', 780, 190, 0.1, 0.16);
        break;
      case 'light_hit':
        tone('triangle', 220, 65, 0.11, 0.36);
        noise('bandpass', 1600, 0.08, 0.32);
        break;
      case 'heavy_hit':
        tone('sawtooth', 170, 42, 0.22, 0.45);
        noise('lowpass', 1200, 0.18, 0.45);
        break;
      case 'combo':
        tone('square', 320, 90, 0.12, 0.26);
        tone('sawtooth', 440, 120, 0.14, 0.24, 0.07);
        noise('bandpass', 2200, 0.16, 0.3, 0.04);
        break;
      case 'block':
        tone('triangle', 380, 140, 0.1, 0.26);
        noise('highpass', 1800, 0.06, 0.22);
        break;
      case 'parry':
        tone('sine', 1280, 1920, 0.22, 0.34);
        tone('triangle', 840, 1240, 0.2, 0.25, 0.02);
        break;
      case 'knockdown':
        tone('sine', 130, 35, 0.28, 0.48);
        noise('lowpass', 700, 0.22, 0.36);
        break;
      case 'fire':
        noise('bandpass', 720, 0.32, 0.42);
        tone('sawtooth', 260, 85, 0.28, 0.22);
        break;
      case 'lightning':
        noise('highpass', 3200, 0.18, 0.38);
        tone('square', 1320, 280, 0.14, 0.24);
        tone('sawtooth', 880, 140, 0.2, 0.22, 0.04);
        break;
      case 'magic':
        tone('sine', 440, 880, 0.22, 0.25);
        tone('triangle', 660, 1320, 0.24, 0.18, 0.04);
        break;
      case 'charge':
        tone('sine', 180, 680, 0.34, 0.26);
        break;
      case 'projectile':
        noise('bandpass', 1900, 0.15, 0.28);
        tone('sawtooth', 580, 210, 0.16, 0.24);
        break;
      case 'explosion':
        tone('sine', 120, 28, 0.45, 0.55);
        noise('lowpass', 950, 0.42, 0.5);
        break;
      case 'ultimate':
        tone('sawtooth', 160, 720, 0.32, 0.35);
        tone('sine', 110, 32, 0.55, 0.5, 0.22);
        noise('bandpass', 1500, 0.48, 0.42, 0.16);
        break;
      case 'ui_nav':
        tone('sine', 520, 640, 0.06, 0.14);
        break;
      case 'ui_select':
        tone('triangle', 440, 880, 0.09, 0.2);
        break;
      case 'ui_confirm':
        tone('triangle', 523.25, 783.99, 0.12, 0.24);
        tone('sine', 783.99, 1046.5, 0.16, 0.2, 0.06);
        break;
      case 'ui_unlock':
        tone('triangle', 523.25, 659.25, 0.12, 0.24, 0);
        tone('triangle', 659.25, 783.99, 0.12, 0.24, 0.09);
        tone('triangle', 783.99, 1046.5, 0.28, 0.28, 0.18);
        break;
      case 'round_start':
        tone('sawtooth', 293.66, 440, 0.22, 0.28, 0);
        tone('triangle', 440, 587.33, 0.3, 0.3, 0.15);
        break;
      case 'ko':
        tone('sawtooth', 240, 45, 0.5, 0.52);
        noise('lowpass', 1100, 0.45, 0.46);
        break;
      case 'victory':
        tone('triangle', 440, 440, 0.14, 0.25, 0);
        tone('triangle', 554.37, 554.37, 0.14, 0.25, 0.12);
        tone('triangle', 659.25, 659.25, 0.16, 0.25, 0.24);
        tone('triangle', 880, 880, 0.42, 0.3, 0.36);
        break;
      case 'defeat':
        tone('sawtooth', 330, 293.66, 0.22, 0.22, 0);
        tone('sawtooth', 277.18, 220, 0.26, 0.22, 0.2);
        tone('sine', 196, 110, 0.45, 0.26, 0.42);
        break;
    }
  }
}
