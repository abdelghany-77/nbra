import React, { useEffect, useState } from 'react';
import { Check, Download, ListPlus, ShieldCheck, X } from 'lucide-react';
import type { AppLanguage, DownloadFormat, UserPlaylist, VocalTrack } from '../types/audio';
import { estimateDownloadSize, formatDuration, formatFileSize } from '../utils/vocalFilter';
import { COPY, getPurityLabel } from '../utils/i18n';

interface DownloadSheetProps {
  track: VocalTrack | null;
  lang: AppLanguage;
  playlists?: UserPlaylist[];
  onClose: () => void;
  onConfirm: (
    track: VocalTrack,
    format: DownloadFormat,
    autoPlayAfterSave: boolean,
    alsoExportFile: boolean,
    targetPlaylistId?: string | null
  ) => void;
}

const FORMAT_OPTIONS: Array<{
  id: DownloadFormat;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}> = [
  {
    id: 'mp3-320',
    titleAr: 'جودة استوديو عالية — 320 kbps',
    titleEn: 'Studio High Quality — 320 kbps',
    descAr: 'الأفضل للنقاء الصوتي والاستماع بالسماعات',
    descEn: 'Best clarity for headphones and studio EQ',
  },
  {
    id: 'mp3-128',
    titleAr: 'جودة قياسية اقتصادية — 128 kbps',
    titleEn: 'Standard Compact — 128 kbps',
    descAr: 'حجم أصغر لتوفير مساحة التخزين على الهاتف',
    descEn: 'Smaller file size to save phone storage',
  },
  {
    id: 'wav-pure',
    titleAr: 'صوت خام غير مضغوط — WAV Pure',
    titleEn: 'Uncompressed Pure Vocal — WAV',
    descAr: 'حفظ مباشر بدون فقدان للتفاصيل الصوتية',
    descEn: 'Lossless pure vocal master format',
  },
];

export const DownloadSheet: React.FC<DownloadSheetProps> = ({
  track,
  lang,
  playlists = [],
  onClose,
  onConfirm,
}) => {
  const [selectedFormat, setSelectedFormat] = useState<DownloadFormat>('mp3-320');
  const [autoPlayAfterSave, setAutoPlayAfterSave] = useState(true);
  const [alsoExportFile, setAlsoExportFile] = useState(false);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('');

  useEffect(() => {
    setSelectedPlaylistId('');
  }, [track?.id]);

  if (!track) return null;

  const t = COPY[lang];
  const displayTitle = lang === 'en' && track.titleEn ? track.titleEn : track.title;
  const displayArtist = lang === 'en' && track.artistEn ? track.artistEn : track.artist;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-sheet-title"
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[var(--nb-surface)] border border-[var(--nb-border-strong)] p-5 sm:p-6 pb-safe shadow-2xl">
        {/* Mobile grab handle */}
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--nb-border-strong)] sm:hidden" />

        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--nb-border)]">
          <div className="min-w-0">
            <h2
              id="download-sheet-title"
              className="font-display text-lg font-bold text-[var(--nb-ink)]"
            >
              {t.downloadSheetTitle}
            </h2>
            <p className="mt-1 truncate text-xs text-[var(--nb-ink-muted)]">
              {displayTitle} · {displayArtist}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Vocal purity & phone storage confirmation line */}
        <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-[var(--nb-accent-soft)] px-3.5 py-2.5 text-xs text-[var(--nb-accent-text)]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            {getPurityLabel(track.purity, lang)} · {formatDuration(track.durationSec)} ·{' '}
            {lang === 'ar'
              ? 'يُحفظ في التحميلات ومكتبتي أوفلاين'
              : 'Saved to Downloads & My Library offline'}
          </span>
        </div>

        <p className="mt-4 mb-2.5 text-xs font-medium text-[var(--nb-ink-muted)]">
          {t.chooseQuality}
        </p>

        <div className="space-y-2">
          {FORMAT_OPTIONS.map((opt) => {
            const active = selectedFormat === opt.id;
            const estSize = formatFileSize(estimateDownloadSize(track.durationSec, opt.id));
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedFormat(opt.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-start transition-colors ${
                  active
                    ? 'border-[var(--nb-accent)] bg-[var(--nb-accent-soft)]'
                    : 'border-[var(--nb-border)] hover:border-[var(--nb-border-strong)] bg-[var(--nb-canvas)]/50'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--nb-ink)]">
                    {lang === 'ar' ? opt.titleAr : opt.titleEn}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--nb-ink-muted)]">
                    {lang === 'ar' ? opt.descAr : opt.descEn}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-[var(--nb-ink-muted)]">
                    ~{estSize}
                  </span>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                      active
                        ? 'border-[var(--nb-accent)] bg-[var(--nb-accent)] text-white'
                        : 'border-[var(--nb-border-strong)]'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Optional: Add directly into a user playlist when saving */}
        {playlists.length > 0 && (
          <div className="mt-4">
            <label
              htmlFor="download-playlist-select"
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--nb-ink-muted)] mb-1.5"
            >
              <ListPlus className="h-3.5 w-3.5 text-[var(--nb-accent-text)]" />
              <span>
                {lang === 'ar'
                  ? 'إضافة تلقائياً إلى قائمة تشغيل (اختياري)'
                  : 'Also add to a playlist (optional)'}
              </span>
            </label>
            <select
              id="download-playlist-select"
              value={selectedPlaylistId}
              onChange={(e) => setSelectedPlaylistId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-canvas)] px-3 text-xs font-medium text-[var(--nb-ink)] focus:border-[var(--nb-accent)] focus:outline-none"
            >
              <option value="">
                {lang === 'ar'
                  ? 'التحميلات ومكتبتي فقط (تلقائي)'
                  : 'Downloads & My Library only (automatic)'}
              </option>
              {playlists.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.name} ({pl.trackIds.length})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-4 space-y-1.5">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl px-1 py-1.5 text-xs text-[var(--nb-ink)] font-medium">
            <input
              type="checkbox"
              checked={autoPlayAfterSave}
              onChange={(e) => setAutoPlayAfterSave(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--nb-accent)]"
            />
            <span>
              {lang === 'ar'
                ? 'تشغيل المقطع فوراً داخل التطبيق من ذاكرة الهاتف بعد التحميل'
                : 'Play inside the app from local storage immediately after saving'}
            </span>
          </label>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl px-1 py-1.5 text-xs text-[var(--nb-ink-muted)]">
            <input
              type="checkbox"
              checked={alsoExportFile}
              onChange={(e) => setAlsoExportFile(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--nb-accent)]"
            />
            <span>
              {lang === 'ar'
                ? 'حفظ نسخة ملف صوتي إضافية في مجلد التنزيلات على الجهاز'
                : 'Also save an extra audio file copy to your Downloads folder'}
            </span>
          </label>
        </div>

        <div className="mt-5 pb-2 sm:pb-0 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-12 rounded-xl border border-[var(--nb-border-strong)] text-sm font-medium text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirm(
                track,
                selectedFormat,
                autoPlayAfterSave,
                alsoExportFile,
                selectedPlaylistId || null
              )
            }
            className="flex-[1.6] h-12 flex items-center justify-center gap-2 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>{lang === 'ar' ? 'حفظ على الهاتف والتشغيل' : 'Save to Phone & Play'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
