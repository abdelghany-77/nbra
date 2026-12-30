import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioWaveform,
  ChevronDown,
  Clock,
  Download,
  Heart,
  ListMusic,
  Loader2,
  Mic2,
  Pause,
  Play,
  Power,
  RefreshCw,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  EqualizerBand,
  EqualizerPresetId,
  RepeatMode,
  VocalTrack,
} from '../types/audio';
import { EQ_PRESETS } from '../services/audioEngine';
import { formatDuration } from '../utils/vocalFilter';
import { COPY, getPurityLabel } from '../utils/i18n';

interface StudioPlayerPanelProps {
  track: VocalTrack | null;
  queue: VocalTrack[];
  lang: AppLanguage;
  isPlaying: boolean;
  isBuffering: boolean;
  isOfflinePlayback: boolean;
  playbackError: string | null;
  currentTime: number;
  duration: number;
  bufferedRatio: number;
  volume: number;
  playbackRate: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  sleepMinutesLeft: number | null;
  loopA: number | null;
  loopB: number | null;
  eqPreset: EqualizerPresetId;
  eqBands: EqualizerBand[];
  eqEnabled: boolean;
  compressorEnabled: boolean;
  preampDb: number;
  isFavorite: boolean;
  isDownloaded: boolean;
  getAudioBars: (barCount: number) => number[];
  onPlayPause: () => void;
  onRetryPlayback: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onSkipBy: (deltaSec: number) => void;
  onCycleAbLoop: () => void;
  onClearAbLoop: () => void;
  onVolumeChange: (vol: number) => void;
  onPlaybackRateChange: (rate: number) => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onSelectEqPreset: (preset: Exclude<EqualizerPresetId, 'custom'>) => void;
  onChangeEqBand: (idx: number, gainDb: number) => void;
  onToggleEqEnabled: (enabled: boolean) => void;
  onToggleCompressorEnabled: (enabled: boolean) => void;
  onChangePreampDb: (db: number) => void;
  onToggleFavorite: (trackId: string) => void;
  onRequestDownload: (track: VocalTrack) => void;
  onSelectQueueTrack: (track: VocalTrack) => void;
  onRemoveQueueTrack: (trackId: string) => void;
  onSetSleepTimer: (minutes: number | null) => void;
  isMobileSheet?: boolean;
  onCloseMobileSheet?: () => void;
}

type StudioSubTab = 'player' | 'eq' | 'lyrics' | 'queue';

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const SPECTRUM_BAR_COUNT = 28;

/**
 * High-DPI 60fps Canvas Acoustic Spectrum Analyzer with falling burnished-brass peak caps.
 * Runs outside React state so audio metering never causes component re-renders.
 */
const SpectrumCanvas: React.FC<{
  isPlaying: boolean;
  getAudioBars: (barCount: number) => number[];
}> = ({ isPlaying, getAudioBars }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const getBarsRef = useRef(getAudioBars);
  getBarsRef.current = getAudioBars;

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const smoothedRef = useRef<number[]>(new Array<number>(SPECTRUM_BAR_COUNT).fill(0.08));
  const peaksRef = useRef<number[]>(new Array<number>(SPECTRUM_BAR_COUNT).fill(0.1));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssWidth = canvas.clientWidth || 260;
      const cssHeight = canvas.clientHeight || 42;
      const targetW = Math.round(cssWidth * dpr);
      const targetH = Math.round(cssHeight * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      const styles = getComputedStyle(document.documentElement);
      const accentColor = styles.getPropertyValue('--nb-accent').trim() || '#0F766E';
      const brassColor = styles.getPropertyValue('--nb-brass').trim() || '#C89B54';
      const idleColor = styles.getPropertyValue('--nb-border-strong').trim() || 'rgba(128,128,128,0.3)';

      const playing = isPlayingRef.current;
      const rawBars = playing
        ? getBarsRef.current(SPECTRUM_BAR_COUNT)
        : new Array<number>(SPECTRUM_BAR_COUNT).fill(0.07);

      const smoothed = smoothedRef.current;
      const peaks = peaksRef.current;

      const padX = 6;
      const padY = 4;
      const usableW = Math.max(20, cssWidth - padX * 2);
      const usableH = Math.max(10, cssHeight - padY * 2);
      const gap = 3;
      const barW = Math.max(2, (usableW - gap * (SPECTRUM_BAR_COUNT - 1)) / SPECTRUM_BAR_COUNT);

      let anyMoving = playing;

      for (let i = 0; i < SPECTRUM_BAR_COUNT; i += 1) {
        const target = Math.max(0.06, Math.min(1, rawBars[i] ?? 0.08));
        // Fast attack, smooth acoustic release
        const alpha = target > smoothed[i] ? 0.36 : 0.14;
        smoothed[i] = smoothed[i] + (target - smoothed[i]) * alpha;

        if (smoothed[i] > peaks[i]) {
          peaks[i] = smoothed[i];
        } else {
          peaks[i] = Math.max(smoothed[i], peaks[i] - 0.012);
        }

        if (!playing && (smoothed[i] > 0.085 || peaks[i] > 0.095)) {
          anyMoving = true;
        }

        const x = padX + i * (barW + gap);
        const h = Math.max(2.5, smoothed[i] * usableH);
        const y = cssHeight - padY - h;

        ctx.fillStyle = playing ? accentColor : idleColor;
        ctx.globalAlpha = playing ? 0.35 + smoothed[i] * 0.65 : 0.45;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, h, 1.5);
        ctx.fill();

        // Falling burnished-brass peak hold cap when playing
        if (playing && peaks[i] > 0.16) {
          const peakY = Math.max(padY, cssHeight - padY - peaks[i] * usableH - 2.5);
          ctx.fillStyle = brassColor;
          ctx.globalAlpha = 0.92;
          ctx.fillRect(x, peakY, barW, 2);
        }
      }

      ctx.globalAlpha = 1;
      if (anyMoving) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <div
      dir="ltr"
      className="mx-auto mt-3 w-full max-w-[260px] rounded-xl border border-[var(--nb-border)] bg-[var(--nb-canvas)]/70 px-1.5 py-1"
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        data-testid="pro-spectrum-canvas"
        className="block h-10 w-full"
      />
    </div>
  );
};

/**
 * Live SVG Parametric Equalizer Response Curve plotting the 5 bands smoothly.
 */
const EqCurveDisplay: React.FC<{ bands: EqualizerBand[]; enabled: boolean }> = ({
  bands,
  enabled,
}) => {
  const width = 280;
  const height = 84;
  const padX = 18;
  const padY = 12;
  const midY = height / 2;

  const { linePath, areaPath, points } = useMemo(() => {
    const pts = bands.map((b, idx) => {
      const x = padX + (idx / Math.max(1, bands.length - 1)) * (width - padX * 2);
      const effectiveGain = enabled ? b.gainDb : 0;
      const norm = Math.max(-12, Math.min(12, effectiveGain)) / 12;
      const y = midY - norm * (midY - padY);
      return { x, y, gain: effectiveGain };
    });

    if (pts.length === 0) return { linePath: '', areaPath: '', points: pts };

    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cpX = (p0.x + p1.x) / 2;
      d += ` C ${cpX} ${p0.y}, ${cpX} ${p1.y}, ${p1.x} ${p1.y}`;
    }

    const area = `${d} L ${pts[pts.length - 1].x} ${midY} L ${pts[0].x} ${midY} Z`;
    return { linePath: d, areaPath: area, points: pts };
  }, [bands, enabled, midY]);

  return (
    <div
      className="relative rounded-xl border border-[var(--nb-border)] bg-[var(--nb-canvas)]/80 px-2 py-1.5"
      dir="ltr"
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[84px] overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="nb-eq-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--nb-accent)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--nb-accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Reference dB gridlines (+6dB, 0dB, -6dB) */}
        <line
          x1={padX}
          y1={padY + (midY - padY) * 0.5}
          x2={width - padX}
          y2={padY + (midY - padY) * 0.5}
          stroke="var(--nb-border)"
          strokeDasharray="2 3"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={midY}
          x2={width - padX}
          y2={midY}
          stroke="var(--nb-border-strong)"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={midY + (midY - padY) * 0.5}
          x2={width - padX}
          y2={midY + (midY - padY) * 0.5}
          stroke="var(--nb-border)"
          strokeDasharray="2 3"
          strokeWidth="1"
        />

        {/* Vertical frequency gridlines */}
        {points.map((pt, i) => (
          <line
            key={i}
            x1={pt.x}
            y1={padY - 2}
            x2={pt.x}
            y2={height - padY + 2}
            stroke="var(--nb-border)"
            strokeWidth="1"
          />
        ))}

        {/* Filled Response Area */}
        <path
          d={areaPath}
          fill="url(#nb-eq-fill)"
          opacity={enabled ? 1 : 0.2}
          className="transition-all duration-150"
        />

        {/* Smooth Parametric Curve */}
        <path
          d={linePath}
          fill="none"
          stroke={enabled ? 'var(--nb-accent)' : 'var(--nb-ink-subtle)'}
          strokeWidth="2.2"
          strokeLinecap="round"
          className="transition-all duration-150"
        />

        {/* Control Points */}
        {points.map((pt, i) => (
          <circle
            key={i}
            cx={pt.x}
            cy={pt.y}
            r="3.8"
            fill="var(--nb-surface)"
            stroke={
              !enabled
                ? 'var(--nb-ink-subtle)'
                : Math.abs(pt.gain) >= 4
                ? 'var(--nb-brass)'
                : 'var(--nb-accent)'
            }
            strokeWidth="2"
            className="transition-all duration-150"
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute top-1.5 end-2.5 font-mono text-[9px] text-[var(--nb-ink-subtle)]">
        +12dB
      </div>
      <div className="pointer-events-none absolute bottom-1.5 end-2.5 font-mono text-[9px] text-[var(--nb-ink-subtle)]">
        -12dB
      </div>
    </div>
  );
};

/**
 * Tactile Vertical Fader Channel for Pro 5-Band EQ Rack (pointer + keyboard accessible).
 */
const VerticalEqFader: React.FC<{
  band: EqualizerBand;
  disabled: boolean;
  onChange: (gainDb: number) => void;
}> = ({ band, disabled, onChange }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const updateFromClientY = (clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return;
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const rawDb = ratio * 24 - 12;
    const snapped = Math.round(rawDb * 2) / 2;
    onChange(Math.max(-12, Math.min(12, snapped)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromClientY(e.clientY);
  };

  const percent = ((band.gainDb + 12) / 24) * 100;
  const fillBottom = band.gainDb >= 0 ? 50 : percent;
  const fillHeight = Math.abs(percent - 50);

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <span
        className={`font-mono text-[10px] tabular-nums font-semibold ${
          disabled
            ? 'text-[var(--nb-ink-subtle)]'
            : band.gainDb === 0
            ? 'text-[var(--nb-ink-muted)]'
            : 'text-[var(--nb-accent-text)]'
        }`}
      >
        {band.gainDb > 0 ? `+${band.gainDb}` : band.gainDb}
      </span>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={`EQ ${band.label}`}
        aria-valuemin={-12}
        aria-valuemax={12}
        aria-valuenow={band.gainDb}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onDoubleClick={() => {
          if (!disabled) onChange(0);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(Math.min(12, band.gainDb + 0.5));
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(Math.max(-12, band.gainDb - 0.5));
          } else if (e.key === 'Home') {
            e.preventDefault();
            onChange(0);
          }
        }}
        className={`relative flex h-24 w-9 items-center justify-center rounded-lg touch-none focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)] ${
          disabled ? 'cursor-not-allowed opacity-45' : 'cursor-ns-resize'
        }`}
      >
        {/* Rail background */}
        <div className="relative h-full w-1.5 rounded-full bg-[var(--nb-surface-muted)]">
          {/* Center 0dB detent notch */}
          <span className="absolute top-1/2 -start-1 -end-1 h-px bg-[var(--nb-border-strong)]" />
          {/* Active gain bar from 0dB center */}
          <div
            className="absolute inset-x-0 rounded-full transition-all duration-75"
            style={{
              bottom: `${fillBottom}%`,
              height: `${fillHeight}%`,
              backgroundColor: Math.abs(band.gainDb) >= 5 ? 'var(--nb-brass)' : 'var(--nb-accent)',
            }}
          />
        </div>

        {/* Precision Console Thumb Cap */}
        <div
          className="pointer-events-none absolute start-1/2 -translate-x-1/2 translate-y-1/2 h-3.5 w-6 rounded-sm border border-[var(--nb-border-strong)] bg-[var(--nb-surface)] shadow-sm flex items-center justify-center transition-all duration-75"
          style={{ bottom: `${percent}%` }}
        >
          <span
            className="h-0.5 w-3 rounded-full"
            style={{
              backgroundColor: disabled ? 'var(--nb-ink-subtle)' : 'var(--nb-accent)',
            }}
          />
        </div>
      </div>

      <span className="font-mono text-[10px] tabular-nums text-[var(--nb-ink-muted)]">
        {band.label}
      </span>
    </div>
  );
};

export const StudioPlayerPanel: React.FC<StudioPlayerPanelProps> = ({
  track,
  queue,
  lang,
  isPlaying,
  isBuffering,
  isOfflinePlayback,
  playbackError,
  currentTime,
  duration,
  bufferedRatio,
  volume,
  playbackRate,
  repeatMode,
  shuffle,
  sleepMinutesLeft,
  loopA,
  loopB,
  eqPreset,
  eqBands,
  eqEnabled,
  compressorEnabled,
  preampDb,
  isFavorite,
  isDownloaded,
  getAudioBars,
  onPlayPause,
  onRetryPlayback,
  onNext,
  onPrev,
  onSeek,
  onSkipBy,
  onCycleAbLoop,
  onClearAbLoop,
  onVolumeChange,
  onPlaybackRateChange,
  onToggleRepeat,
  onToggleShuffle,
  onSelectEqPreset,
  onChangeEqBand,
  onToggleEqEnabled,
  onToggleCompressorEnabled,
  onChangePreampDb,
  onToggleFavorite,
  onRequestDownload,
  onSelectQueueTrack,
  onRemoveQueueTrack,
  onSetSleepTimer,
  isMobileSheet = false,
  onCloseMobileSheet,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<StudioSubTab>('player');
  const [imgFailed, setImgFailed] = useState(false);
  const [showRemaining, setShowRemaining] = useState(false);

  // Fix stale image failure when switching tracks
  useEffect(() => {
    setImgFailed(false);
  }, [track?.id, track?.coverUrl]);

  const t = COPY[lang];

  if (!track) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--nb-accent-soft)] text-[var(--nb-accent-text)]">
          <Mic2 className="h-6 w-6" />
        </div>
        <h3 className="mt-4 font-display text-base font-semibold text-[var(--nb-ink)]">
          {lang === 'ar' ? 'استوديو الصوت الصافي' : 'Pure Vocal Studio'}
        </h3>
        <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-[var(--nb-ink-muted)]">
          {lang === 'ar'
            ? 'اختر أي نشيد أو مقطع صوتي لبدء الاستماع وضبط المعادل الصوتي.'
            : 'Select any vocal track to start playback and tune the 5-band equalizer.'}
        </p>
      </div>
    );
  }

  const displayTitle = lang === 'en' && track.titleEn ? track.titleEn : track.title;
  const displayArtist = lang === 'en' && track.artistEn ? track.artistEn : track.artist;
  const effectiveDuration = Math.max(1, duration > 0 ? duration : track.durationSec || 1);
  const playedPct = Math.max(0, Math.min(100, (currentTime / effectiveDuration) * 100));
  const bufferedPct = Math.max(playedPct, Math.min(100, bufferedRatio * 100));
  const remainingSec = Math.max(0, effectiveDuration - currentTime);

  const loopAPct =
    loopA !== null ? Math.max(0, Math.min(100, (loopA / effectiveDuration) * 100)) : null;
  const loopBPct =
    loopB !== null ? Math.max(0, Math.min(100, (loopB / effectiveDuration) * 100)) : null;

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    onPlaybackRateChange(next);
  };

  const cycleSleep = () => {
    if (sleepMinutesLeft === null) onSetSleepTimer(15);
    else if (sleepMinutesLeft <= 15) onSetSleepTimer(30);
    else if (sleepMinutesLeft <= 30) onSetSleepTimer(60);
    else onSetSleepTimer(null);
  };

  const abLabel =
    loopA !== null && loopB !== null
      ? `A-B`
      : loopA !== null
      ? `A ${formatDuration(loopA)}`
      : 'A-B';

  return (
    <div
      className={`flex flex-col ${
        isMobileSheet
          ? 'h-full overflow-y-auto bg-[var(--nb-canvas)] px-5 pt-safe pb-safe'
          : 'rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5'
      }`}
    >
      <div className={isMobileSheet ? 'pt-3 pb-8 flex flex-col flex-1' : 'contents'}>
      {/* Top Pro Console Strip */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--nb-border)]">
        <div className="min-w-0 flex items-center gap-1.5 text-xs text-[var(--nb-ink-muted)]">
          <span className="font-semibold text-[var(--nb-ink)] truncate">{t.nowPlaying}</span>
          {isOfflinePlayback && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[var(--nb-brass)] whitespace-nowrap">
                {t.offlineReady}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* A-B Repeat Loop Control */}
          <button
            type="button"
            onClick={onCycleAbLoop}
            onContextMenu={(e) => {
              e.preventDefault();
              onClearAbLoop();
            }}
            aria-label={
              lang === 'ar'
                ? 'تكرار مقطع بين نقطتين A-B'
                : 'Set A-B vocal loop points'
            }
            title={
              loopA !== null && loopB !== null
                ? `${formatDuration(loopA)} → ${formatDuration(loopB)}`
                : lang === 'ar'
                ? 'اضغط لتحديد بداية ونهاية التكرار A-B'
                : 'Click to mark A-B loop start and end'
            }
            data-testid="ab-loop-btn"
            className={`h-8 px-2 rounded-lg text-[11px] font-mono tabular-nums font-semibold transition-colors whitespace-nowrap ${
              loopA !== null && loopB !== null
                ? 'bg-[var(--nb-brass-soft)] text-[var(--nb-brass)] border border-[var(--nb-brass)]/40'
                : loopA !== null
                ? 'bg-[var(--nb-accent-soft)] text-[var(--nb-accent-text)]'
                : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
            }`}
          >
            {abLabel}
          </button>

          <button
            type="button"
            onClick={cycleSpeed}
            aria-label={t.playbackSpeed}
            className="h-8 px-2 rounded-lg text-[11px] font-mono tabular-nums font-medium text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors whitespace-nowrap"
          >
            {playbackRate}x
          </button>

          <button
            type="button"
            onClick={cycleSleep}
            aria-label={t.sleepTimer}
            className={`h-8 px-2 inline-flex items-center gap-1 rounded-lg text-[11px] font-mono tabular-nums transition-colors whitespace-nowrap ${
              sleepMinutesLeft
                ? 'bg-[var(--nb-accent-soft)] text-[var(--nb-accent-text)] font-medium'
                : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{sleepMinutesLeft ? `${sleepMinutesLeft}m` : t.sleepOff}</span>
          </button>

          {isMobileSheet && onCloseMobileSheet && (
            <button
              type="button"
              onClick={onCloseMobileSheet}
              aria-label={lang === 'ar' ? 'إغلاق المشغل' : 'Close player'}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:bg-[var(--nb-surface-muted)] hover:text-[var(--nb-ink)] transition-colors"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Architectural Underline Mode Tabs */}
      <div
        className="grid grid-cols-4 border-b border-[var(--nb-border)]"
        role="tablist"
        aria-label={lang === 'ar' ? 'أوضاع المشغل' : 'Player modes'}
      >
        {(
          [
            { id: 'player', label: lang === 'ar' ? 'المشغل' : 'Player' },
            { id: 'eq', label: lang === 'ar' ? 'المعادل' : 'EQ' },
            { id: 'lyrics', label: t.lyrics },
            { id: 'queue', label: lang === 'ar' ? `القائمة (${queue.length})` : `Queue (${queue.length})` },
          ] as const
        ).map((tab) => {
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveSubTab(tab.id)}
              className={`relative h-10 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)] ${
                active
                  ? 'text-[var(--nb-accent-text)] font-semibold'
                  : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
              }`}
            >
              {tab.label}
              {active && (
                <span className="absolute inset-x-3 bottom-0 h-0.5 bg-[var(--nb-accent)] rounded-full" />
              )}
            </button>
          );
        })}
      </div>

      {/* Sub-Tab 1: Studio Artwork Sleeve + Live 60fps Canvas Spectrum */}
      {activeSubTab === 'player' && (
        <div className="mt-4">
          <div className="mx-auto aspect-square w-full max-w-[232px] overflow-hidden rounded-xl border border-[var(--nb-border)] bg-[var(--nb-surface-muted)]">
            {!imgFailed && track.coverUrl ? (
              <img
                src={track.coverUrl}
                alt={displayTitle}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[var(--nb-surface-muted)] text-[var(--nb-accent-text)]">
                <Mic2 className="h-12 w-12" />
              </div>
            )}
          </div>

          {/* 60fps Hi-DPI Canvas 28-Band Acoustic Spectrum Analyzer */}
          <SpectrumCanvas isPlaying={isPlaying} getAudioBars={getAudioBars} />

          {/* Track Identity & Direct Actions */}
          <div className="mt-3.5 flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <h3 className="truncate font-display text-base font-bold text-[var(--nb-ink)]">
                {displayTitle}
              </h3>
              <p className="mt-0.5 truncate text-xs text-[var(--nb-ink-muted)]">
                <span>{displayArtist}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="text-[var(--nb-accent-text)] font-medium">
                  {getPurityLabel(track.purity, lang)}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(track.id)}
                aria-label={lang === 'ar' ? 'تفضيل المقطع الحالي' : 'Toggle favorite'}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                  isFavorite
                    ? 'text-[var(--nb-accent-text)] bg-[var(--nb-accent-soft)]'
                    : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
                }`}
              >
                <Heart className={`h-4.5 w-4.5 ${isFavorite ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => onRequestDownload(track)}
                aria-label={lang === 'ar' ? 'تحميل المقطع الحالي' : 'Download current track'}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                  isDownloaded
                    ? 'text-[var(--nb-accent-text)] bg-[var(--nb-accent-soft)]'
                    : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
                }`}
              >
                <Download className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Pro Mastering Equalizer (SVG Curve + Vertical 5-Band Fader Rack + DSP Toggles) */}
      {activeSubTab === 'eq' && (
        <div className="mt-4 space-y-3.5" data-testid="pro-eq-console">
          {/* DSP Toolbar: EQ Power + Vocal Leveler + Reset */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleEqEnabled(!eqEnabled)}
                aria-pressed={eqEnabled}
                className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  eqEnabled
                    ? 'bg-[var(--nb-accent)] text-white'
                    : 'bg-[var(--nb-surface-muted)] text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                <Power className="h-3 w-3" />
                <span>{eqEnabled ? 'EQ ON' : 'BYPASS'}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleCompressorEnabled(!compressorEnabled)}
                aria-pressed={compressorEnabled}
                title={
                  lang === 'ar'
                    ? 'موازن ديناميكي يضبط مستوى الصوت البشري'
                    : 'Studio Vocal Leveler (Dynamics Compressor)'
                }
                className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                  compressorEnabled
                    ? 'bg-[var(--nb-brass-soft)] text-[var(--nb-brass)] border border-[var(--nb-brass)]/35'
                    : 'bg-[var(--nb-surface-muted)] text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                <AudioWaveform className="h-3 w-3" />
                <span>{lang === 'ar' ? 'موازن' : 'Leveler'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectEqPreset('flat');
                onChangePreampDb(0);
              }}
              aria-label={lang === 'ar' ? 'إعادة ضبط المعادل' : 'Reset EQ to flat'}
              className="inline-flex items-center gap-1 text-xs text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{lang === 'ar' ? 'تصفير' : 'Reset'}</span>
            </button>
          </div>

          {/* Live SVG Parametric Frequency Response Curve */}
          <EqCurveDisplay bands={eqBands} enabled={eqEnabled} />

          {/* 5-Column Vertical Precision Fader Rack */}
          <div
            className="grid grid-cols-5 gap-1 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-canvas)]/45 px-2 py-3"
            dir="ltr"
          >
            {eqBands.map((band, idx) => (
              <VerticalEqFader
                key={band.frequency}
                band={band}
                disabled={!eqEnabled}
                onChange={(gain) => onChangeEqBand(idx, gain)}
              />
            ))}
          </div>

          {/* Preamp Trim Control (-6dB to +6dB) */}
          <div className="flex items-center gap-2.5" dir="ltr">
            <span className="text-[11px] font-medium text-[var(--nb-ink-muted)] whitespace-nowrap">
              {lang === 'ar' ? 'Preamp' : 'Preamp'}
            </span>
            <input
              type="range"
              min={-6}
              max={6}
              step={0.5}
              value={preampDb}
              aria-label={lang === 'ar' ? 'تضخيم الإشارة Preamp' : 'Preamp gain'}
              onChange={(e) => onChangePreampDb(Number(e.target.value))}
              className="studio-slider flex-1"
            />
            <span className="w-11 text-end font-mono text-[11px] tabular-nums text-[var(--nb-ink-muted)]">
              {preampDb > 0 ? `+${preampDb}` : preampDb}dB
            </span>
          </div>

          {/* Vocal Mastering Presets */}
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(EQ_PRESETS) as Array<Exclude<EqualizerPresetId, 'custom'>>).map(
              (presetKey) => {
                const active = eqPreset === presetKey && eqEnabled;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => {
                      if (!eqEnabled) onToggleEqEnabled(true);
                      onSelectEqPreset(presetKey);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[var(--nb-accent)] text-white'
                        : 'bg-[var(--nb-surface-muted)] text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                    }`}
                  >
                    {lang === 'ar' ? EQ_PRESETS[presetKey].labelAr : EQ_PRESETS[presetKey].labelEn}
                  </button>
                );
              }
            )}
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Synchronized Lyrics */}
      {activeSubTab === 'lyrics' && (
        <div className="studio-scroll mt-4 max-h-[300px] overflow-y-auto space-y-1.5 pe-1">
          {track.lyrics && track.lyrics.length > 0 ? (
            track.lyrics.map((line, i) => {
              const nextTime = track.lyrics?.[i + 1]?.timeSec ?? Number.POSITIVE_INFINITY;
              const active = currentTime >= line.timeSec && currentTime < nextTime;
              return (
                <button
                  key={`${line.timeSec}-${i}`}
                  type="button"
                  onClick={() => onSeek(line.timeSec)}
                  className={`block w-full text-start rounded-xl px-3 py-2 text-sm leading-relaxed transition-colors ${
                    active
                      ? 'bg-[var(--nb-accent-soft)] font-semibold text-[var(--nb-accent-text)]'
                      : 'text-[var(--nb-ink-muted)] hover:bg-[var(--nb-surface-muted)] hover:text-[var(--nb-ink)]'
                  }`}
                >
                  {line.text}
                </button>
              );
            })
          ) : (
            <p className="py-12 text-center text-sm text-[var(--nb-ink-muted)]">
              {lang === 'ar'
                ? 'لا تتوفر كلمات متزامنة لهذا المقطع حالياً.'
                : 'No synchronized lyrics available for this vocal track.'}
            </p>
          )}
        </div>
      )}

      {/* Sub-Tab 4: Playback Queue */}
      {activeSubTab === 'queue' && (
        <div className="studio-scroll mt-4 max-h-[300px] overflow-y-auto divide-y divide-[var(--nb-border)] pe-1">
          {queue.map((qTrack) => {
            const active = qTrack.id === track.id;
            const qTitle = lang === 'en' && qTrack.titleEn ? qTrack.titleEn : qTrack.title;
            return (
              <div
                key={qTrack.id}
                className="flex items-center justify-between gap-2 px-2 py-2"
              >
                <button
                  type="button"
                  onClick={() => onSelectQueueTrack(qTrack)}
                  className={`flex flex-1 items-center gap-2.5 min-w-0 text-start transition-colors ${
                    active
                      ? 'text-[var(--nb-accent-text)] font-semibold'
                      : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                  }`}
                >
                  <ListMusic className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  <span className="truncate text-xs">{qTitle}</span>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-[11px] tabular-nums text-[var(--nb-ink-subtle)]">
                    {formatDuration(qTrack.durationSec)}
                  </span>
                  {!active && queue.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveQueueTrack(qTrack.id)}
                      aria-label={lang === 'ar' ? 'إزالة من القائمة' : 'Remove from queue'}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--nb-ink-subtle)] hover:text-red-500 hover:bg-red-500/10 transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inline Stream Error Recovery Banner */}
      {playbackError && (
        <div
          role="alert"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="truncate">{playbackError}</span>
          </div>
          <button
            type="button"
            onClick={onRetryPlayback}
            className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 px-2.5 py-1 font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{lang === 'ar' ? 'إعادة' : 'Retry'}</span>
          </button>
        </div>
      )}

      {/* Pro Transport & Layered Timeline Deck (Universal LTR media axis) */}
      <div className="mt-4 pt-3.5 border-t border-[var(--nb-border)]" dir="ltr">
        {/* Layered Scrubbing Rail: Buffered + Played + A-B Loop Range */}
        <div className="relative h-6 flex items-center">
          <div className="pointer-events-none relative h-1.5 w-full rounded-full bg-[var(--nb-surface-muted)] overflow-hidden">
            {/* Buffered Segment */}
            <div
              className="absolute inset-y-0 start-0 bg-[var(--nb-border-strong)] transition-all duration-200"
              style={{ width: `${bufferedPct}%` }}
            />
            {/* Active Played Segment */}
            <div
              className="absolute inset-y-0 start-0 bg-[var(--nb-accent)]"
              style={{ width: `${playedPct}%` }}
            />
            {/* A-B Repeat Loop Highlight */}
            {loopAPct !== null && loopBPct !== null && loopBPct > loopAPct && (
              <div
                className="absolute inset-y-0 bg-[var(--nb-brass)]/75"
                style={{
                  left: `${loopAPct}%`,
                  width: `${loopBPct - loopAPct}%`,
                }}
              />
            )}
          </div>

          {/* A / B Marker Ticks */}
          {loopAPct !== null && (
            <span
              className="pointer-events-none absolute top-0.5 h-4 w-0.5 bg-[var(--nb-brass)] rounded-full"
              style={{ left: `${loopAPct}%` }}
            />
          )}
          {loopBPct !== null && (
            <span
              className="pointer-events-none absolute top-0.5 h-4 w-0.5 bg-[var(--nb-brass)] rounded-full"
              style={{ left: `${loopBPct}%` }}
            />
          )}

          {/* Native Accessible Range Overlay */}
          <input
            type="range"
            min={0}
            max={effectiveDuration}
            step={0.25}
            value={Math.min(currentTime, effectiveDuration)}
            aria-label={lang === 'ar' ? 'شريط التقديم والترجيع' : 'Seek audio position'}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />

          {/* Tactile Playhead Knob */}
          <span
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full bg-[var(--nb-accent)] ring-2 ring-[var(--nb-surface)] shadow-xs"
            style={{ left: `${playedPct}%` }}
          />
        </div>

        {/* Timestamps + Remaining Toggle + Active A-B Badge */}
        <div className="mt-0.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-[var(--nb-ink-muted)]">
          <span>{formatDuration(currentTime)}</span>

          {loopA !== null && loopB !== null ? (
            <button
              type="button"
              onClick={onClearAbLoop}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--nb-brass)] hover:underline"
            >
              <span>
                {formatDuration(loopA)}–{formatDuration(loopB)}
              </span>
              <X className="h-3 w-3" />
            </button>
          ) : isBuffering ? (
            <span className="text-[10px] text-[var(--nb-accent-text)] font-sans">
              {lang === 'ar' ? 'جاري التحميل...' : 'Buffering...'}
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => setShowRemaining((v) => !v)}
            aria-label={
              lang === 'ar' ? 'التبديل بين الوقت المتبقي والمدة الكاملة' : 'Toggle remaining time'
            }
            className="hover:text-[var(--nb-ink)] transition-colors"
          >
            {showRemaining ? `-${formatDuration(remainingSec)}` : formatDuration(effectiveDuration)}
          </button>
        </div>

        {/* Main Pro Transport Buttons: Shuffle | -10s | Prev | Play/Pause | Next | +10s | Repeat */}
        <div className="mt-3.5 flex items-center justify-between gap-0.5">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label={lang === 'ar' ? 'تشغيل عشوائي' : 'Toggle shuffle'}
            aria-pressed={shuffle}
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
              shuffle
                ? 'text-[var(--nb-accent-text)] bg-[var(--nb-accent-soft)]'
                : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
            }`}
          >
            <Shuffle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onSkipBy(-10)}
            aria-label={lang === 'ar' ? 'ترجيع 10 ثوانٍ' : 'Rewind 10 seconds'}
            title="-10s"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="pointer-events-none absolute text-[8px] font-mono font-bold mt-0.5">
              10
            </span>
          </button>

          <button
            type="button"
            onClick={onPrev}
            aria-label={lang === 'ar' ? 'المقطع السابق' : 'Previous track'}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
          >
            <SkipBack className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={onPlayPause}
            aria-label={
              isPlaying
                ? lang === 'ar'
                  ? 'إيقاف مؤقت'
                  : 'Pause'
                : lang === 'ar'
                ? 'تشغيل'
                : 'Play'
            }
            className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white shadow-sm transition-transform active:scale-95 shrink-0"
          >
            {isBuffering ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-5 w-5 fill-current" />
            ) : (
              <Play className="h-5 w-5 fill-current ms-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label={lang === 'ar' ? 'المقطع التالي' : 'Next track'}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
          >
            <SkipForward className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={() => onSkipBy(10)}
            aria-label={lang === 'ar' ? 'تقديم 10 ثوانٍ' : 'Forward 10 seconds'}
            title="+10s"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
          >
            <RotateCw className="h-4 w-4" />
            <span className="pointer-events-none absolute text-[8px] font-mono font-bold mt-0.5">
              10
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleRepeat}
            aria-label={lang === 'ar' ? 'تكرار التشغيل' : 'Cycle repeat mode'}
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
              repeatMode !== 'off'
                ? 'text-[var(--nb-accent-text)] bg-[var(--nb-accent-soft)]'
                : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="h-4 w-4" />
            ) : (
              <Repeat className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Precision Volume Row */}
        <div className="mt-3.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
            aria-label={lang === 'ar' ? 'كتم الصوت' : 'Mute or unmute'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
          >
            {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={volume}
            aria-label={lang === 'ar' ? 'مستوى الصوت' : 'Volume'}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="studio-slider flex-1"
          />
          <span className="w-8 text-end font-mono text-[11px] tabular-nums text-[var(--nb-ink-muted)]">
            {Math.round(volume * 100)}%
          </span>
        </div>
      </div>
      </div>
    </div>
  );
};
