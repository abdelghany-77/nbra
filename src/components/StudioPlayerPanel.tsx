import React, { useState } from 'react';
import {
  ChevronDown,
  Clock,
  Download,
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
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
  isOfflinePlayback: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  playbackRate: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  sleepMinutesLeft: number | null;
  eqPreset: EqualizerPresetId;
  eqBands: EqualizerBand[];
  isFavorite: boolean;
  isDownloaded: boolean;
  visualizerBars: number[];
  onPlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onPlaybackRateChange: (rate: number) => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onSelectEqPreset: (preset: Exclude<EqualizerPresetId, 'custom'>) => void;
  onChangeEqBand: (idx: number, gainDb: number) => void;
  onToggleFavorite: (trackId: string) => void;
  onRequestDownload: (track: VocalTrack) => void;
  onSelectQueueTrack: (track: VocalTrack) => void;
  onSetSleepTimer: (minutes: number | null) => void;
  isMobileSheet?: boolean;
  onCloseMobileSheet?: () => void;
}

type StudioSubTab = 'player' | 'eq' | 'lyrics' | 'queue';

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export const StudioPlayerPanel: React.FC<StudioPlayerPanelProps> = ({
  track,
  queue,
  lang,
  isPlaying,
  isOfflinePlayback,
  currentTime,
  duration,
  volume,
  playbackRate,
  repeatMode,
  shuffle,
  sleepMinutesLeft,
  eqPreset,
  eqBands,
  isFavorite,
  isDownloaded,
  visualizerBars,
  onPlayPause,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onPlaybackRateChange,
  onToggleRepeat,
  onToggleShuffle,
  onSelectEqPreset,
  onChangeEqBand,
  onToggleFavorite,
  onRequestDownload,
  onSelectQueueTrack,
  onSetSleepTimer,
  isMobileSheet = false,
  onCloseMobileSheet,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<StudioSubTab>('player');
  const [imgFailed, setImgFailed] = useState(false);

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
  const effectiveDuration = duration > 0 ? duration : track.durationSec;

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

  return (
    <div
      className={`flex flex-col ${
        isMobileSheet
          ? 'h-full overflow-y-auto bg-[var(--nb-canvas)] px-5 pt-4 pb-8'
          : 'rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5'
      }`}
    >
      {/* Top Console Strip */}
      <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[var(--nb-border)]">
        <div className="min-w-0 flex items-center gap-1.5 text-xs text-[var(--nb-ink-muted)]">
          <span className="font-medium text-[var(--nb-ink)]">{t.nowPlaying}</span>
          {isOfflinePlayback && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[var(--nb-brass)]">{t.offlineReady}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={cycleSpeed}
            aria-label={t.playbackSpeed}
            className="h-9 px-2.5 rounded-lg text-xs font-mono tabular-nums font-medium text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors whitespace-nowrap"
          >
            {playbackRate}x
          </button>
          <button
            type="button"
            onClick={cycleSleep}
            aria-label={t.sleepTimer}
            className={`h-9 px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-mono tabular-nums transition-colors whitespace-nowrap ${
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
            { id: 'queue', label: t.queue },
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

      {/* Sub-Tab 1: Studio Artwork Sleeve + Dedicated Acoustic Spectrum Bar */}
      {activeSubTab === 'player' && (
        <div className="mt-5">
          <div className="mx-auto aspect-square w-full max-w-[244px] overflow-hidden rounded-xl border border-[var(--nb-border)] bg-[var(--nb-surface-muted)]">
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

          {/* Dedicated Acoustic Frequency Channel (below artwork, never obscuring cover) */}
          <div
            className="mx-auto mt-3 flex h-7 w-full max-w-[244px] items-end justify-between gap-1 rounded-lg bg-[var(--nb-surface-muted)] px-3 py-1.5"
            aria-hidden="true"
          >
            {visualizerBars.map((val, idx) => {
              const level = isPlaying ? Math.max(0.16, val) : 0.14;
              const isPeak = isPlaying && val > 0.72;
              return (
                <span
                  key={idx}
                  className="w-1 rounded-full transition-transform duration-100 origin-bottom"
                  style={{
                    height: '16px',
                    backgroundColor: isPeak ? 'var(--nb-brass)' : 'var(--nb-accent)',
                    opacity: isPlaying ? 0.92 : 0.35,
                    transform: `scaleY(${level})`,
                  }}
                />
              );
            })}
          </div>

          {/* Track Identity & Direct Actions */}
          <div className="mt-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-display text-base font-bold text-[var(--nb-ink)]">
                {displayTitle}
              </h3>
              <p className="mt-1 truncate text-xs text-[var(--nb-ink-muted)]">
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

      {/* Sub-Tab 2: 5-Band Vocal Mastering Equalizer */}
      {activeSubTab === 'eq' && (
        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--nb-ink)]">
              <Sliders className="h-4 w-4 text-[var(--nb-accent-text)]" />
              <span>{t.equalizer}</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectEqPreset('flat')}
              aria-label={lang === 'ar' ? 'إعادة ضبط المعادل' : 'Reset EQ to flat'}
              className="inline-flex items-center gap-1 text-xs text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{lang === 'ar' ? 'تصفير' : 'Reset'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(EQ_PRESETS) as Array<Exclude<EqualizerPresetId, 'custom'>>).map(
              (presetKey) => {
                const active = eqPreset === presetKey;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => onSelectEqPreset(presetKey)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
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

          <div className="space-y-3.5 pt-2">
            {eqBands.map((band, idx) => (
              <div key={band.frequency} className="flex items-center gap-3">
                <span className="w-12 font-mono text-xs tabular-nums text-[var(--nb-ink-muted)]">
                  {band.label}
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={band.gainDb}
                  aria-label={`EQ ${band.label}`}
                  onChange={(e) => onChangeEqBand(idx, Number(e.target.value))}
                  className="studio-slider flex-1"
                />
                <span
                  className={`w-12 text-end font-mono text-xs tabular-nums font-medium ${
                    band.gainDb === 0
                      ? 'text-[var(--nb-ink-muted)]'
                      : 'text-[var(--nb-accent-text)]'
                  }`}
                >
                  {band.gainDb > 0 ? `+${band.gainDb}` : band.gainDb}dB
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Synchronized Lyrics */}
      {activeSubTab === 'lyrics' && (
        <div className="studio-scroll mt-4 max-h-[285px] overflow-y-auto space-y-1.5 pe-1">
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
        <div className="studio-scroll mt-4 max-h-[285px] overflow-y-auto divide-y divide-[var(--nb-border)] pe-1">
          {queue.map((qTrack) => {
            const active = qTrack.id === track.id;
            const qTitle = lang === 'en' && qTrack.titleEn ? qTrack.titleEn : qTrack.title;
            return (
              <button
                key={qTrack.id}
                type="button"
                onClick={() => onSelectQueueTrack(qTrack)}
                className={`flex w-full items-center justify-between gap-3 px-2.5 py-2.5 text-start transition-colors ${
                  active
                    ? 'text-[var(--nb-accent-text)] font-semibold'
                    : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ListMusic className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  <span className="truncate text-xs">{qTitle}</span>
                </div>
                <span className="font-mono text-[11px] tabular-nums opacity-75 shrink-0">
                  {formatDuration(qTrack.durationSec)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Transport & Timeline Deck (Universal LTR media axis) */}
      <div className="mt-5 pt-4 border-t border-[var(--nb-border)]" dir="ltr">
        <input
          type="range"
          min={0}
          max={Math.max(1, effectiveDuration)}
          step={0.5}
          value={Math.min(currentTime, effectiveDuration)}
          aria-label={lang === 'ar' ? 'شريط التقديم والترجيع' : 'Seek audio position'}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="studio-slider w-full"
        />
        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-[var(--nb-ink-muted)]">
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(effectiveDuration)}</span>
        </div>

        {/* Main Transport Buttons */}
        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label={lang === 'ar' ? 'تشغيل عشوائي' : 'Toggle shuffle'}
            aria-pressed={shuffle}
            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
              shuffle
                ? 'text-[var(--nb-accent-text)] bg-[var(--nb-accent-soft)]'
                : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
            }`}
          >
            <Shuffle className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label={lang === 'ar' ? 'المقطع السابق' : 'Previous track'}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
            >
              <SkipBack className="h-5 w-5" />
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
              className="flex h-13 w-13 items-center justify-center rounded-full bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white shadow-sm transition-transform active:scale-95"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="h-5 w-5 fill-current ms-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label={lang === 'ar' ? 'المقطع التالي' : 'Next track'}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
            >
              <SkipForward className="h-5 w-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleRepeat}
            aria-label={lang === 'ar' ? 'تكرار التشغيل' : 'Cycle repeat mode'}
            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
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

        {/* Volume Row */}
        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
            aria-label={lang === 'ar' ? 'كتم الصوت' : 'Mute or unmute'}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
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
          <span className="w-9 text-end font-mono text-[11px] tabular-nums text-[var(--nb-ink-muted)]">
            {Math.round(volume * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
};
