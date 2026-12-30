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
  index?: number;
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
  index,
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
    downloadJob &&
    (downloadJob.status === 'queued' ||
      downloadJob.status === 'downloading' ||
      downloadJob.status === 'saving');

  return (
    <div
      className={`group flex items-center gap-3 px-2.5 py-2.5 sm:px-3 sm:gap-3.5 rounded-[var(--nb-radius)] transition-colors duration-150 ${
        isCurrent
          ? 'bg-[var(--nb-accent-soft)]'
          : 'hover:bg-[var(--nb-surface-muted)]/70'
      }`}
    >
      {/* Optional Editorial Track Index */}
      {typeof index === 'number' && (
        <span
          className={`hidden sm:inline-block w-6 text-center font-mono text-[11px] tabular-nums shrink-0 ${
            isCurrent ? 'text-[var(--nb-accent-text)] font-semibold' : 'text-[var(--nb-ink-subtle)]'
          }`}
        >
          {String(index + 1).padStart(2, '0')}
        </span>
      )}

      {/* Artwork + Play Overlay Button */}
      <button
        type="button"
        onClick={() => onPlayToggle(track)}
        aria-label={
          isCurrent && isPlaying
            ? `${lang === 'ar' ? 'إيقاف' : 'Pause'} ${displayTitle}`
            : `${lang === 'ar' ? 'تشغيل' : 'Play'} ${displayTitle}`
        }
        className={`relative shrink-0 overflow-hidden rounded-[var(--nb-radius-sm)] border border-[var(--nb-border)] bg-[var(--nb-surface-muted)] focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)] ${
          compact ? 'h-12 w-12' : 'h-14 w-14'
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
          <div className="flex h-full w-full items-center justify-center bg-[var(--nb-surface-muted)] text-[var(--nb-accent-text)]">
            <Volume2 className="h-5 w-5" />
          </div>
        )}
        <span
          className={`absolute inset-0 flex items-center justify-center bg-black/50 text-white transition-opacity duration-150 ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="h-4 w-4 fill-current ms-0.5" />
          )}
        </span>
      </button>

      {/* Track Title + Clean Unboxed Metadata */}
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onPlayToggle(track)}
          className="block w-full text-start focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)] rounded"
        >
          <p
            className={`truncate text-sm font-semibold leading-snug ${
              isCurrent ? 'text-[var(--nb-accent-text)]' : 'text-[var(--nb-ink)]'
            }`}
          >
            {displayTitle}
          </p>
        </button>

        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-[var(--nb-ink-muted)]">
          <span className="truncate min-w-0">{displayArtist}</span>
          <span aria-hidden="true" className="shrink-0 sm:hidden">·</span>
          <span className="shrink-0 font-mono tabular-nums sm:hidden">{formatDuration(track.durationSec)}</span>
        </div>
        <div className="mt-1 flex min-w-0 items-center gap-1 sm:gap-1.5 overflow-hidden whitespace-nowrap text-[10px] sm:text-[11px]">
          <span className="shrink-0 rounded-full bg-[var(--nb-accent-soft)] px-1.5 sm:px-2 py-0.5 font-medium text-[var(--nb-accent-text)]">{purityText}</span>
          {track.source === 'youtube' && (
            <span className="shrink-0 rounded-full bg-[var(--nb-surface-muted)] px-1.5 sm:px-2 py-0.5 text-[var(--nb-ink-muted)]">
              {lang === 'ar' ? 'يوتيوب' : 'YouTube'}
            </span>
          )}
          {track.source === 'soundcloud' && (
            <span className="shrink-0 rounded-full bg-[var(--nb-brass-soft)] px-1.5 sm:px-2 py-0.5 font-medium text-[var(--nb-brass)]">
              {lang === 'ar' ? 'تحميل مباشر' : 'Direct'}
            </span>
          )}
          {downloadedSizeBytes ? (
            <>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline font-mono tabular-nums">{formatFileSize(downloadedSizeBytes)}</span>
            </>
          ) : (
            <>
              <span className="hidden md:inline" aria-hidden="true">·</span>
              <span className="hidden md:inline font-mono tabular-nums text-[var(--nb-ink-subtle)]">{track.bitrateKbps} kbps</span>
            </>
          )}
        </div>

        {isDownloading && downloadJob && (
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--nb-surface-muted)]">
              <div
                className="h-full bg-[var(--nb-accent)] transition-all duration-150"
                style={{ width: `${Math.max(8, downloadJob.progress)}%` }}
              />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--nb-accent-text)]">
              {downloadJob.progress}%
            </span>
          </div>
        )}
      </div>

      {/* Dedicated Tabular Duration Column (Desktop/Tablet) */}
      <span className="hidden sm:inline-block font-mono text-xs tabular-nums text-[var(--nb-ink-muted)] shrink-0 pe-1">
        {formatDuration(track.durationSec)}
      </span>

      {/* Action Controls (accessible hit targets on mobile & desktop) */}
      <div className="flex items-center -me-1 sm:me-0 shrink-0">
        <button
          type="button"
          onClick={() => onToggleFavorite(track.id)}
          aria-label={
            isFavorite
              ? `${lang === 'ar' ? 'إزالة من المفضلة' : 'Remove favorite'} ${displayTitle}`
              : `${lang === 'ar' ? 'إضافة للمفضلة' : 'Favorite'} ${displayTitle}`
          }
          className={`flex h-8 w-8 sm:h-11 sm:w-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)] ${
            isFavorite
              ? 'text-[var(--nb-accent-text)]'
              : 'text-[var(--nb-ink-subtle)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
          }`}
        >
          <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>

        {onAddToPlaylist && (
          <button
            type="button"
            onClick={() => onAddToPlaylist(track)}
            aria-label={`${lang === 'ar' ? 'إضافة لقائمة تشغيل' : 'Add to playlist'} ${displayTitle}`}
            className="flex h-8 w-8 sm:h-11 sm:w-11 items-center justify-center rounded-xl text-[var(--nb-ink-subtle)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)]"
          >
            <ListPlus className="h-4 w-4" />
          </button>
        )}

        {onExportDisk && isDownloaded && (
          <button
            type="button"
            onClick={() => onExportDisk(track.id)}
            aria-label={`${lang === 'ar' ? 'حفظ كملف على الجهاز' : 'Export audio file'} ${displayTitle}`}
            title={lang === 'ar' ? 'حفظ كملف على الجهاز' : 'Export audio file'}
            className="flex h-8 w-8 sm:h-11 sm:w-11 items-center justify-center rounded-xl text-[var(--nb-accent-text)] hover:bg-[var(--nb-accent-soft)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)]"
          >
            <HardDriveDownload className="h-4 w-4" />
          </button>
        )}

        {onDeleteDownload && isDownloaded ? (
          <button
            type="button"
            onClick={() => onDeleteDownload(track.id)}
            aria-label={`${lang === 'ar' ? 'حذف النسخة المحلية' : 'Delete local download'} ${displayTitle}`}
            className="flex h-8 w-8 sm:h-11 sm:w-11 items-center justify-center rounded-xl text-[var(--nb-ink-subtle)] hover:text-red-500 hover:bg-red-500/10 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)]"
          >
            <Trash2 className="h-4 w-4" />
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
            className={`flex h-8 w-8 sm:h-11 sm:w-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)] ${
              isDownloaded
                ? 'text-[var(--nb-accent-text)] hover:bg-[var(--nb-accent-soft)]'
                : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
            }`}
          >
            {isDownloaded ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Download className="h-4 w-4" />
            )}
          </button>
        )}
      </div>
    </div>
  );
};
