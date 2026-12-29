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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[var(--nb-surface)] border border-[var(--nb-border-strong)] p-6 shadow-2xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--nb-border-strong)] sm:hidden" />

        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--nb-border)]">
          <h2 id="settings-modal-title" className="font-display text-lg font-bold text-[var(--nb-ink)]">
            {t.settingsTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Theme Switcher */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-[var(--nb-ink)]">{t.themeLabel}</span>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--nb-surface-muted)] p-1">
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  theme === 'dark'
                    ? 'bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-xs font-semibold'
                    : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>{t.themeDark}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                className={`flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  theme === 'light'
                    ? 'bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-xs font-semibold'
                    : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>{t.themeLight}</span>
              </button>
            </div>
          </div>

          {/* Language Switcher */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-[var(--nb-ink)]">{t.languageLabel}</span>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--nb-surface-muted)] p-1">
              <button
                type="button"
                onClick={() => onChangeLang('ar')}
                className={`flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  lang === 'ar'
                    ? 'bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-xs font-semibold'
                    : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>العربية</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  lang === 'en'
                    ? 'bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-xs font-semibold'
                    : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>English</span>
              </button>
            </div>
          </div>

          {/* Capacitor Android APK Packaging & App Icon Preview Panel */}
          <div className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-canvas)] p-4">
            <div className="flex items-center gap-3.5">
              <img
                src={APP_ICON_SRC}
                alt={t.brand}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-2xl object-cover border border-[var(--nb-border-strong)] shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--nb-ink)]">
                  <Smartphone className="h-4 w-4 text-[var(--nb-accent-text)] shrink-0" />
                  <span className="truncate">{t.capacitorTitle}</span>
                </div>
                <p
                  className="mt-0.5 font-mono text-[11px] text-[var(--nb-ink-muted)] truncate"
                  dir="ltr"
                >
                  Nabra · com.nabra.vocalplayer
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[var(--nb-ink-muted)]">
              {t.capacitorDesc}
            </p>
            <div
              className="mt-3 rounded-lg bg-[#0C0C0B] border border-white/10 p-3 font-mono text-[11px] leading-relaxed text-[#34D3A5] text-left"
              dir="ltr"
            >
              <div>npm run build</div>
              <div>npx cap add android</div>
              <div>npx cap sync android</div>
              <div>npx cap open android</div>
            </div>
            <p className="mt-2.5 text-xs text-[var(--nb-ink-muted)]">
              {lang === 'ar'
                ? `وضع التشغيل الحالي: ${
                    native
                      ? 'تطبيق Android APK أصلي (Capacitor Filesystem)'
                      : 'متصفح الويب (IndexedDB + تنزيل مباشر للجهاز)'
                  }`
                : `Current runtime: ${
                    native
                      ? 'Native Android APK (Capacitor Filesystem)'
                      : 'Web Preview (IndexedDB + direct disk save)'
                  }`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
