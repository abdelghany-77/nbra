import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDriveDownload,
  Heart,
  ListPlus,
  Pause,
  Play,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { ActiveDownloadJob, AppLanguage, VocalTrack } from '../types/audio';
import { formatDuration, formatFileSize } from '../utils/vocalFilter';
import { getPurityLabel } from '../utils/i18n';

interface TrackRowProps {
  track: VocalTrack;
  lang: AppLanguage;
  isCurrent: boolean;
  isPlaying: boolean;
  isFavorite: boolean;
  isDownloaded: boolean;
  downloadJob?: ActiveDownloadJob;
  downloadedSizeBytes?: number;
  onPlayToggle: (track: VocalTrack) => void;
  onRequestDownload: (track: VocalTrack) => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToPlaylist?: (track: VocalTrack) => void;
  onExportDisk?: (trackId: string) => void;
  onDeleteDownload?: (trackId: string) => void;
  compact?: boolean;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  lang,
  isCurrent,
  isPlaying,
  isFavorite,
  isDownloaded,
  downloadJob,
  downloadedSizeBytes,
  onPlayToggle,
  onRequestDownload,
  onToggleFavorite,
  onAddToPlaylist,
  onExportDisk,
  onDeleteDownload,
  compact = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const displayTitle = lang === 'en' && track.titleEn ? track.titleEn : track.title;
  const displayArtist = lang === 'en' && track.artistEn ? track.artistEn : track.artist;
  const purityText = getPurityLabel(track.purity, lang);
  const isDownloading =
    downloadJob && (downloadJob.status === 'queued' || downloadJob.status === 'downloading' || downloadJob.status === 'saving');

  return (
    <div
      className={`group flex items-center gap-3.5 rounded-2xl px-3 py-2.5 transition-colors duration-150 ${
        isCurrent
          ? 'bg-emerald-500/10 dark:bg-emerald-500/12'
          : 'hover:bg-slate-200/60 dark:hover:bg-white/[0.04]'
      }`}
    >
      {/* Artwork + Play Overlay Button */}
      <button
        type="button"
        onClick={() => onPlayToggle(track)}
        aria-label={
          isCurrent && isPlaying
            ? `${lang === 'ar' ? 'إيقاف' : 'Pause'} ${displayTitle}`
            : `${lang === 'ar' ? 'تشغيل' : 'Play'} ${displayTitle}`
        }
        className={`relative shrink-0 overflow-hidden rounded-xl bg-slate-200 dark:bg-[#1C202A] focus-visible:outline-2 focus-visible:outline-emerald-500 ${
          compact ? 'h-11 w-11' : 'h-13 w-13'
        }`}
      >
        {!imgFailed && track.coverUrl ? (
          <img
            src={track.coverUrl}
            alt={displayTitle}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-900/50 to-slate-900 text-emerald-300">
            <Volume2 className="h-5 w-5" />
          </div>
        )}
        <span
          className={`absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity duration-150 ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="h-4.5 w-4.5 fill-current" />
          ) : (
            <Play className="h-4.5 w-4.5 fill-current" />
          )}
        </span>
      </button>

      {/* Track Title + Clean Unboxed Metadata */}
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onPlayToggle(track)}
          className="block w-full text-start focus-visible:outline-2 focus-visible:outline-emerald-500 rounded"
        >
          <p
            className={`truncate text-sm font-semibold leading-snug ${
              isCurrent
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {displayTitle}
          </p>
        </button>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate max-w-[160px]">{displayArtist}</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700 dark:text-emerald-400/90 font-medium">{purityText}</span>
          {track.source === 'youtube' && (
            <>
              <span aria-hidden="true">·</span>
              <span>{lang === 'ar' ? 'يوتيوب صافي' : 'YouTube Vocal'}</span>
            </>
          )}
          {track.source === 'soundcloud' && (
            <>
              <span aria-hidden="true">·</span>
              <span>{lang === 'ar' ? 'تحميل مباشر' : 'Direct Audio'}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatDuration(track.durationSec)}</span>
          {downloadedSizeBytes ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatFileSize(downloadedSizeBytes)}</span>
            </>
          ) : (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{track.bitrateKbps} kbps</span>
            </>
          )}
        </div>

        {isDownloading && downloadJob && (
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-150"
                style={{ width: `${Math.max(8, downloadJob.progress)}%` }}
              />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400">
              {downloadJob.progress}%
            </span>
          </div>
        )}
      </div>

      {/* Action Controls (44px accessible hit targets) */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onToggleFavorite(track.id)}
          aria-label={
            isFavorite
              ? `${lang === 'ar' ? 'إزالة من المفضلة' : 'Remove favorite'} ${displayTitle}`
              : `${lang === 'ar' ? 'إضافة للمفضلة' : 'Favorite'} ${displayTitle}`
          }
          className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500 ${
            isFavorite
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200'
          }`}
        >
          <Heart className={`h-4.5 w-4.5 ${isFavorite ? 'fill-current' : ''}`} />
        </button>

        {onAddToPlaylist && (
          <button
            type="button"
            onClick={() => onAddToPlaylist(track)}
            aria-label={`${lang === 'ar' ? 'إضافة لقائمة تشغيل' : 'Add to playlist'} ${displayTitle}`}
            className="hidden sm:flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            <ListPlus className="h-4.5 w-4.5" />
          </button>
        )}

        {onExportDisk && isDownloaded && (
          <button
            type="button"
            onClick={() => onExportDisk(track.id)}
            aria-label={`${lang === 'ar' ? 'حفظ كملف على الجهاز' : 'Export audio file'} ${displayTitle}`}
            title={lang === 'ar' ? 'حفظ كملف على الجهاز' : 'Export audio file'}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            <HardDriveDownload className="h-4.5 w-4.5" />
          </button>
        )}

        {onDeleteDownload && isDownloaded ? (
          <button
            type="button"
            onClick={() => onDeleteDownload(track.id)}
            aria-label={`${lang === 'ar' ? 'حذف النسخة المحلية' : 'Delete local download'} ${displayTitle}`}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            <Trash2 className="h-4.5 w-4.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled={Boolean(isDownloading)}
            onClick={() => onRequestDownload(track)}
            aria-label={
              isDownloaded
                ? `${lang === 'ar' ? 'محمل محلياً — إعادة التحميل' : 'Saved locally — download again'} ${displayTitle}`
                : `${lang === 'ar' ? 'تحميل محلي' : 'Download locally'} ${displayTitle}`
            }
            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500 ${
              isDownloaded
                ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-white/10'
            }`}
          >
            {isDownloaded ? (
              <CheckCircle2 className="h-4.5 w-4.5" />
            ) : (
              <Download className="h-4.5 w-4.5" />
            )}
          </button>
        )}
      </div>
    </div>
  );
};
