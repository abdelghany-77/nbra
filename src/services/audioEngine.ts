import type { EqualizerBand, EqualizerPresetId } from '../types/audio';

export const EQ_PRESETS: Record<
  Exclude<EqualizerPresetId, 'custom'>,
  { labelAr: string; labelEn: string; gains: number[] }
> = {
  'vocal-clarity': {
    labelAr: 'نقاء بشري',
    labelEn: 'Vocal Clarity',
    gains: [-2, 1, 4.5, 3.5, 1.5],
  },
  'studio-hall': {
    labelAr: 'صدى الاستوديو',
    labelEn: 'Studio Hall',
    gains: [2, 2.5, 1.5, 3, 2.5],
  },
  'warm-acapella': {
    labelAr: 'دفء الأكابيلا',
    labelEn: 'Warm Acapella',
    gains: [3.5, 3, 1, -0.5, 1],
  },
  'spoken-word': {
    labelAr: 'شعر وإلقاء',
    labelEn: 'Spoken Word',
    gains: [-4, 0.5, 5, 4, 0],
  },
  flat: {
    labelAr: 'متوازن',
    labelEn: 'Balanced',
    gains: [0, 0, 0, 0, 0],
  },
};

export const EQ_FREQUENCIES: Array<{ frequency: number; label: string }> = [
  { frequency: 60, label: '60Hz' },
  { frequency: 230, label: '230Hz' },
  { frequency: 910, label: '910Hz' },
  { frequency: 3600, label: '3.6kHz' },
  { frequency: 14000, label: '14kHz' },
];

export function createInitialBands(preset: Exclude<EqualizerPresetId, 'custom'> = 'vocal-clarity'): EqualizerBand[] {
  const gains = EQ_PRESETS[preset].gains;
  return EQ_FREQUENCIES.map((f, idx) => ({
    frequency: f.frequency,
    label: f.label,
    gainDb: gains[idx] ?? 0,
  }));
}

/**
 * Lark Player-grade Web Audio Engine with 5-band parametric vocal equalizer,
 * live frequency analyser, and seamless playback controls.
 */
export class VocalAudioEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private currentObjectUrl: string | null = null;

  constructor() {
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'metadata';
  }

  private ensureAudioGraph(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.sourceNode = this.ctx.createMediaElementSource(this.audio);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.82;

      this.filters = EQ_FREQUENCIES.map((band, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.type =
          idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = band.frequency;
        filter.Q.value = 1.1;
        filter.gain.value = EQ_PRESETS['vocal-clarity'].gains[idx] ?? 0;
        return filter;
      });

      let prev: AudioNode = this.sourceNode;
      for (const f of this.filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    } catch {
      // Fallback safely to direct HTMLAudioElement output if AudioContext is restricted
      this.ctx = null;
    }
  }

  public getElement(): HTMLAudioElement {
    return this.audio;
  }

  public async loadSource(url: string, isObjectUrl = false): Promise<void> {
    if (this.currentObjectUrl && this.currentObjectUrl !== url) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
    if (isObjectUrl) {
      this.currentObjectUrl = url;
    }
    this.audio.src = url;
    this.audio.load();
  }

  public async play(): Promise<void> {
    this.ensureAudioGraph();
    await this.audio.play();
  }

  public pause(): void {
    this.audio.pause();
  }

  public seek(timeSec: number): void {
    if (Number.isFinite(timeSec) && timeSec >= 0) {
      this.audio.currentTime = timeSec;
    }
  }

  public setVolume(vol: number): void {
    this.audio.volume = Math.max(0, Math.min(1, vol));
  }

  public setPlaybackRate(rate: number): void {
    this.audio.playbackRate = Math.max(0.5, Math.min(2.0, rate));
  }

  public applyEqualizerBands(bands: EqualizerBand[]): void {
    this.filters.forEach((filter, idx) => {
      const target = bands[idx]?.gainDb ?? 0;
      filter.gain.value = Math.max(-12, Math.min(12, target));
    });
  }

  public getFrequencyBars(barCount = 18): number[] {
    if (!this.analyser) {
      return new Array<number>(barCount).fill(0.15);
    }
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    const bars: number[] = [];
    for (let i = 0; i < barCount; i += 1) {
      const idx = Math.floor((i / barCount) * data.length);
      bars.push(Math.max(0.1, (data[idx] ?? 0) / 255));
    }
    return bars;
  }

  public dispose(): void {
    this.audio.pause();
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
    }
    if (this.ctx) {
      void this.ctx.close();
    }
  }
}
