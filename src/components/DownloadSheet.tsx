import React, { useState } from 'react';
import { Check, Download, ShieldCheck, X } from 'lucide-react';
import type { AppLanguage, DownloadFormat, VocalTrack } from '../types/audio';
import { estimateDownloadSize, formatDuration, formatFileSize } from '../utils/vocalFilter';
import { COPY, getPurityLabel } from '../utils/i18n';

interface DownloadSheetProps {
  track: VocalTrack | null;
  lang: AppLanguage;
  onClose: () => void;
  onConfirm: (
    track: VocalTrack,
    format: DownloadFormat,
    autoPlayAfterSave: boolean,
    alsoExportFile: boolean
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
  onClose,
  onConfirm,
}) => {
  const [selectedFormat, setSelectedFormat] = useState<DownloadFormat>('mp3-320');
  const [autoPlayAfterSave, setAutoPlayAfterSave] = useState(true);
  const [alsoExportFile, setAlsoExportFile] = useState(false);

  if (!track) return null;

  const t = COPY[lang];
  const displayTitle = lang === 'en' && track.titleEn ? track.titleEn : track.title;
  const displayArtist = lang === 'en' && track.artistEn ? track.artistEn : track.artist;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-sheet-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#14171E] border border-slate-200 dark:border-white/10 p-5 sm:p-6 shadow-2xl">
        {/* Mobile grab handle */}
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/15 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="download-sheet-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              {t.downloadSheetTitle}
            </h2>
            <p className="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">
              {displayTitle} · {displayArtist}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Vocal purity & phone storage confirmation line */}
        <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            {getPurityLabel(track.purity, lang)} · {formatDuration(track.durationSec)} ·{' '}
            {lang === 'ar'
              ? 'حفظ على الهاتف للتشغيل داخل التطبيق أوفلاين'
              : 'Saved to phone for offline in-app playback'}
          </span>
        </div>

        <p className="mt-5 mb-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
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
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-start transition-colors ${
                  active
                    ? 'border-emerald-600 bg-emerald-500/8 dark:border-emerald-500 dark:bg-emerald-500/12'
                    : 'border-slate-200 hover:border-slate-300 dark:border-white/10 dark:hover:border-white/20'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'ar' ? opt.titleAr : opt.titleEn}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? opt.descAr : opt.descEn}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    ~{estSize}
                  </span>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                      active
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500'
                        : 'border-slate-300 dark:border-white/25'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-1.5">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl px-1 py-1.5 text-xs text-slate-700 dark:text-slate-200 font-medium">
            <input
              type="checkbox"
              checked={autoPlayAfterSave}
              onChange={(e) => setAutoPlayAfterSave(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>
              {lang === 'ar'
                ? 'تشغيل المقطع فوراً داخل التطبيق من ذاكرة الهاتف بعد التحميل'
                : 'Play inside the app from local storage immediately after saving'}
            </span>
          </label>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl px-1 py-1.5 text-xs text-slate-500 dark:text-slate-400">
            <input
              type="checkbox"
              checked={alsoExportFile}
              onChange={(e) => setAlsoExportFile(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>
              {lang === 'ar'
                ? 'تصدير نسخة ملف إضافية أيضاً إلى مجلد التنزيلات (يُحفظ تلقائياً في Documents/Nabra على أندرويد)'
                : 'Also export an extra file copy to Downloads (auto-saved to Documents/Nabra on Android)'}
            </span>
          </label>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-12 rounded-xl border border-slate-200 dark:border-white/12 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(track, selectedFormat, autoPlayAfterSave, alsoExportFile)}
            className="flex-[1.6] h-12 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>{lang === 'ar' ? 'حفظ على الهاتف والتشغيل' : 'Save to Phone & Play'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
