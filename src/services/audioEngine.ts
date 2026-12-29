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

export function createInitialBands(
  preset: Exclude<EqualizerPresetId, 'custom'> = 'vocal-clarity'
): EqualizerBand[] {
  const gains = EQ_PRESETS[preset].gains;
  return EQ_FREQUENCIES.map((f, idx) => ({
    frequency: f.frequency,
    label: f.label,
    gainDb: gains[idx] ?? 0,
  }));
}

/**
 * Pro Studio Web Audio DSP Engine:
 * - 5-band parametric vocal equalizer with live bypass switch
 * - DynamicsCompressor vocal leveler (tames peaks, clarifies quiet phrases)
 * - Clean preamp gain stage (-6dB to +6dB)
 * - High-resolution 64-bin AnalyserNode for 60fps Canvas spectrum metering
 */
export class VocalAudioEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private compressor: DynamicsCompressorNode | null = null;
  private preampNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private currentObjectUrl: string | null = null;

  private savedGains: number[] = [...EQ_PRESETS['vocal-clarity'].gains];
  private eqEnabled = true;
  private compressorEnabled = true;
  private preampDb = 0;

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

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.sourceNode = this.ctx.createMediaElementSource(this.audio);

      this.filters = EQ_FREQUENCIES.map((band, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.type =
          idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = band.frequency;
        filter.Q.value = 1.15;
        filter.gain.value = this.eqEnabled ? (this.savedGains[idx] ?? 0) : 0;
        return filter;
      });

      this.compressor = this.ctx.createDynamicsCompressor();
      this.applyCompressorParams();

      this.preampNode = this.ctx.createGain();
      this.applyPreampGain();

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;

      let prev: AudioNode = this.sourceNode;
      for (const f of this.filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(this.compressor);
      this.compressor.connect(this.preampNode);
      this.preampNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  private applyCompressorParams(): void {
    if (!this.compressor) return;
    if (this.compressorEnabled) {
      this.compressor.threshold.value = -20;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.2;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.18;
    } else {
      // Transparent pass-through
      this.compressor.threshold.value = 0;
      this.compressor.knee.value = 0;
      this.compressor.ratio.value = 1;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.1;
    }
  }

  private applyPreampGain(): void {
    if (!this.preampNode) return;
    const clampedDb = Math.max(-6, Math.min(6, this.preampDb));
    this.preampNode.gain.value = Math.pow(10, clampedDb / 20);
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
      const dur = Number.isFinite(this.audio.duration) ? this.audio.duration : timeSec;
      this.audio.currentTime = Math.max(0, Math.min(timeSec, dur || timeSec));
    }
  }

  public setVolume(vol: number): void {
    this.audio.volume = Math.max(0, Math.min(1, vol));
  }

  public setPlaybackRate(rate: number): void {
    this.audio.playbackRate = Math.max(0.5, Math.min(2.0, rate));
  }

  public setEqEnabled(enabled: boolean): void {
    this.eqEnabled = enabled;
    this.filters.forEach((filter, idx) => {
      filter.gain.value = enabled ? (this.savedGains[idx] ?? 0) : 0;
    });
  }

  public setCompressorEnabled(enabled: boolean): void {
    this.compressorEnabled = enabled;
    this.applyCompressorParams();
  }

  public setPreampDb(db: number): void {
    this.preampDb = Math.max(-6, Math.min(6, db));
    this.applyPreampGain();
  }

  public applyEqualizerBands(bands: EqualizerBand[]): void {
    this.savedGains = bands.map((b) => Math.max(-12, Math.min(12, b.gainDb)));
    this.filters.forEach((filter, idx) => {
      filter.gain.value = this.eqEnabled ? (this.savedGains[idx] ?? 0) : 0;
    });
  }

  public getBufferedRatio(): number {
    const dur = this.audio.duration;
    if (!Number.isFinite(dur) || dur <= 0 || this.audio.buffered.length === 0) return 0;
    try {
      const end = this.audio.buffered.end(this.audio.buffered.length - 1);
      return Math.max(0, Math.min(1, end / dur));
    } catch {
      return 0;
    }
  }

  public getFrequencyBars(barCount = 28): number[] {
    if (!this.analyser) {
      return new Array<number>(barCount).fill(0.1);
    }
    const binCount = this.analyser.frequencyBinCount;
    const data = new Uint8Array(binCount);
    this.analyser.getByteFrequencyData(data);

    // Map bars logarithmically across the human vocal band (bins 1..~42 at 44.1k/48k)
    const minBin = 1;
    const maxBin = Math.max(minBin + 4, Math.min(binCount - 1, Math.floor(binCount * 0.62)));
    const bars: number[] = [];

    for (let i = 0; i < barCount; i += 1) {
      const t = i / Math.max(1, barCount - 1);
      const exactBin = minBin * Math.pow(maxBin / minBin, t);
      const lo = Math.floor(exactBin);
      const hi = Math.min(binCount - 1, lo + 1);
      const frac = exactBin - lo;

      const rawLo = (data[lo] ?? 0) / 255;
      const rawHi = (data[hi] ?? 0) / 255;
      const interpolated = rawLo * (1 - frac) + rawHi * frac;

      // Subtle presence tilt so upper vocal harmonics stay visually lively
      const tilt = 0.92 + t * 0.35;
      bars.push(Math.max(0.08, Math.min(1, interpolated * tilt)));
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
