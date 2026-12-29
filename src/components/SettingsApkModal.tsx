import React from 'react';
import { Globe, Moon, Smartphone, Sun, X } from 'lucide-react';
import type { AppLanguage } from '../types/audio';
import { isCapacitorNative } from '../services/localStorageDb';
import { COPY } from '../utils/i18n';
import { APP_ICON_SRC } from './BrandLogo';

interface SettingsApkModalProps {
  open: boolean;
  lang: AppLanguage;
  theme: 'dark' | 'light';
  onClose: () => void;
  onChangeTheme: (theme: 'dark' | 'light') => void;
  onChangeLang: (lang: AppLanguage) => void;
}

export const SettingsApkModal: React.FC<SettingsApkModalProps> = ({
  open,
  lang,
  theme,
  onClose,
  onChangeTheme,
  onChangeLang,
}) => {
  if (!open) return null;
  const t = COPY[lang];
  const native = isCapacitorNative();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#14171E] border border-slate-200 dark:border-white/10 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/[0.08]">
          <h2 id="settings-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
            {t.settingsTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Theme Switcher */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {t.themeLabel}
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] p-1">
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  theme === 'dark'
                    ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>{t.themeDark}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                className={`flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  theme === 'light'
                    ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>{t.themeLight}</span>
              </button>
            </div>
          </div>

          {/* Language Switcher */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {t.languageLabel}
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] p-1">
              <button
                type="button"
                onClick={() => onChangeLang('ar')}
                className={`flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  lang === 'ar'
                    ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>العربية</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  lang === 'en'
                    ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>English</span>
              </button>
            </div>
          </div>

          {/* Capacitor Android APK Packaging & App Icon Preview Panel */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1218] p-4">
            <div className="flex items-center gap-3.5">
              <img
                src={APP_ICON_SRC}
                alt={t.brand}
                className="h-14 w-14 rounded-2xl object-cover ring-1 ring-slate-900/10 dark:ring-white/15 shadow-md shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Smartphone className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{t.capacitorTitle}</span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                  Nabra · com.nabra.vocalplayer
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {t.capacitorDesc}
            </p>
            <div className="mt-3 rounded-xl bg-slate-900 dark:bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-emerald-300 text-left" dir="ltr">
              <div>npm run build</div>
              <div>npx cap add android</div>
              <div>npx cap sync android</div>
              <div>npx cap open android</div>
            </div>
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? `وضع التشغيل الحالي: ${native ? 'تطبيق Android APK أصلي (Capacitor Filesystem)' : 'متصفح الويب (IndexedDB + تنزيل مباشر للجهاز)'}`
                : `Current runtime: ${native ? 'Native Android APK (Capacitor Filesystem)' : 'Web Preview (IndexedDB + direct disk save)'}`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
