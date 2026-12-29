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
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Mic2 className="h-7 w-7" />
        </div>
        <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
          {lang === 'ar' ? 'استوديو الصوت الصافي' : 'Pure Vocal Studio'}
        </h3>
        <p className="mt-1.5 max-w-xs text-sm text-slate-500 dark:text-slate-400">
          {lang === 'ar'
            ? 'اختر أي نشيد أو مقطع أكابيلا لبدء التشغيل الفوري والتحكم بالمعادل الصوتي.'
            : 'Select any vocal track or acapella to start playback and tune the 5-band equalizer.'}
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
          ? 'h-full overflow-y-auto bg-white dark:bg-[#0C0E12] px-5 pt-4 pb-8'
          : 'rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-5'
      }`}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200/80 dark:border-white/[0.07]">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.nowPlaying}
            {isOfflinePlayback ? ` · ${t.offlineReady}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={cycleSpeed}
            aria-label={t.playbackSpeed}
            className="h-9 px-2.5 rounded-lg text-xs font-mono tabular-nums font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            {playbackRate}x
          </button>
          <button
            type="button"
            onClick={cycleSleep}
            aria-label={t.sleepTimer}
            className={`h-9 px-2.5 flex items-center gap-1 rounded-lg text-xs font-mono tabular-nums transition-colors ${
              sleepMinutesLeft
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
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
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-mode Segmented Control */}
      <div
        className="mt-4 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 dark:bg-white/[0.05] p-1"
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
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeSubTab === tab.id}
            onClick={() => setActiveSubTab(tab.id)}
            className={`h-9 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              activeSubTab === tab.id
                ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sub-Tab 1: Main Visual Player */}
      {activeSubTab === 'player' && (
        <div className="mt-5">
          <div className="relative mx-auto aspect-square w-full max-w-[260px] overflow-hidden rounded-2xl bg-slate-200 dark:bg-[#1C202A]">
            {!imgFailed && track.coverUrl ? (
              <img
                src={track.coverUrl}
                alt={displayTitle}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-950 to-slate-900 text-emerald-300">
                <Mic2 className="h-12 w-12" />
              </div>
            )}
            {/* Live acoustic frequency bar visualizer overlay at bottom edge */}
            <div
              className="absolute inset-x-0 bottom-0 flex h-14 items-end justify-center gap-1 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-4 pb-3"
              aria-hidden="true"
            >
              {visualizerBars.map((val, idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-emerald-400/90 transition-transform duration-100 origin-bottom"
                  style={{
                    height: '28px',
                    transform: `scaleY(${isPlaying ? Math.max(0.18, val) : 0.14})`,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
                {displayTitle}
              </h3>
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {displayArtist} · {getPurityLabel(track.purity, lang)}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(track.id)}
                aria-label={lang === 'ar' ? 'تفضيل المقطع الحالي' : 'Toggle favorite'}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                  isFavorite
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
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
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Download className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Lark Player 5-Band Vocal Equalizer */}
      {activeSubTab === 'eq' && (
        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Sliders className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>{t.equalizer}</span>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {eqPreset === 'custom'
                ? lang === 'ar'
                  ? 'مخصص'
                  : 'Custom'
                : lang === 'ar'
                ? EQ_PRESETS[eqPreset].labelAr
                : EQ_PRESETS[eqPreset].labelEn}
            </span>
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
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/12'
                    }`}
                  >
                    {lang === 'ar' ? EQ_PRESETS[presetKey].labelAr : EQ_PRESETS[presetKey].labelEn}
                  </button>
                );
              }
            )}
          </div>

          <div className="space-y-3 pt-1">
            {eqBands.map((band, idx) => (
              <div key={band.frequency} className="flex items-center gap-3">
                <span className="w-12 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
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
                <span className="w-11 text-end font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                  {band.gainDb > 0 ? `+${band.gainDb}` : band.gainDb}dB
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Synchronized Lyrics */}
      {activeSubTab === 'lyrics' && (
        <div className="mt-5 max-h-[270px] overflow-y-auto space-y-3 pe-1">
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
                      ? 'bg-emerald-500/12 font-semibold text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  {line.text}
                </button>
              );
            })
          ) : (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'لا تتوفر كلمات متزامنة لهذا المقطع حالياً.'
                : 'No synchronized lyrics available for this vocal track.'}
            </p>
          )}
        </div>
      )}

      {/* Sub-Tab 4: Playback Queue */}
      {activeSubTab === 'queue' && (
        <div className="mt-5 max-h-[270px] overflow-y-auto space-y-1.5 pe-1">
          {queue.map((qTrack) => {
            const active = qTrack.id === track.id;
            const qTitle = lang === 'en' && qTrack.titleEn ? qTrack.titleEn : qTrack.title;
            return (
              <button
                key={qTrack.id}
                type="button"
                onClick={() => onSelectQueueTrack(qTrack)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-start transition-colors ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ListMusic className="h-4 w-4 shrink-0 opacity-70" />
                  <span className="truncate text-xs">{qTitle}</span>
                </div>
                <span className="font-mono text-[11px] tabular-nums opacity-70 shrink-0">
                  {formatDuration(qTrack.durationSec)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Scrubber & Transport Controls (Universal LTR media timeline) */}
      <div className="mt-6 pt-4 border-t border-slate-200/80 dark:border-white/[0.07]" dir="ltr">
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
        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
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
                ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
            }`}
          >
            <Shuffle className="h-4.5 w-4.5" />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label={lang === 'ar' ? 'المقطع السابق' : 'Previous track'}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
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
              className="flex h-13 w-13 items-center justify-center rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-transform active:scale-95"
            >
              {isPlaying ? (
                <Pause className="h-5.5 w-5.5 fill-current" />
              ) : (
                <Play className="h-5.5 w-5.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label={lang === 'ar' ? 'المقطع التالي' : 'Next track'}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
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
                ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="h-4.5 w-4.5" />
            ) : (
              <Repeat className="h-4.5 w-4.5" />
            )}
          </button>
        </div>

        {/* Volume Row */}
        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
            aria-label={lang === 'ar' ? 'كتم الصوت' : 'Mute or unmute'}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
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
          <span className="w-9 text-end font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {Math.round(volume * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
};
