import React from 'react';
import { AudioWaveform, Globe, Keyboard, Moon, Sliders, Sun, X } from 'lucide-react';
import type { AppLanguage } from '../types/audio';
import { COPY } from '../utils/i18n';

interface SettingsApkModalProps {
  open: boolean;
  lang: AppLanguage;
  theme: 'dark' | 'light';
  eqEnabled: boolean;
  compressorEnabled: boolean;
  onClose: () => void;
  onChangeTheme: (theme: 'dark' | 'light') => void;
  onChangeLang: (lang: AppLanguage) => void;
  onToggleEqEnabled: (enabled: boolean) => void;
  onToggleCompressorEnabled: (enabled: boolean) => void;
}

export const SettingsApkModal: React.FC<SettingsApkModalProps> = ({
  open,
  lang,
  theme,
  eqEnabled,
  compressorEnabled,
  onClose,
  onChangeTheme,
  onChangeLang,
  onToggleEqEnabled,
  onToggleCompressorEnabled,
}) => {
  if (!open) return null;
  const t = COPY[lang];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[var(--nb-surface)] border border-[var(--nb-border-strong)] p-6 shadow-2xl">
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

          {/* Pro Audio Engine Settings */}
          <div className="pt-4 border-t border-[var(--nb-border)] space-y-3">
            <p className="text-xs font-semibold text-[var(--nb-ink-muted)] uppercase tracking-wider">
              {lang === 'ar' ? 'معالجة الصوت الاحترافية' : 'Studio Audio Processing'}
            </p>

            <button
              type="button"
              role="switch"
              aria-checked={eqEnabled}
              onClick={() => onToggleEqEnabled(!eqEnabled)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-canvas)]/60 px-3.5 py-3 text-start hover:border-[var(--nb-border-strong)] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--nb-accent-soft)] text-[var(--nb-accent-text)]">
                  <Sliders className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--nb-ink)]">
                    {lang === 'ar' ? 'المعادل الصوتي خماسي النطاق' : '5-Band Vocal Equalizer'}
                  </p>
                  <p className="text-xs text-[var(--nb-ink-muted)] truncate">
                    {lang === 'ar'
                      ? 'تفعيل أو تجاوز منحنى المعادل الصوتي'
                      : 'Enable or bypass live EQ curve shaping'}
                  </p>
                </div>
              </div>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  eqEnabled ? 'bg-[var(--nb-accent)]' : 'bg-[var(--nb-surface-muted)] border border-[var(--nb-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                    eqEnabled
                      ? lang === 'ar'
                        ? '-translate-x-6'
                        : 'translate-x-6'
                      : lang === 'ar'
                      ? '-translate-x-1'
                      : 'translate-x-1'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={compressorEnabled}
              onClick={() => onToggleCompressorEnabled(!compressorEnabled)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-canvas)]/60 px-3.5 py-3 text-start hover:border-[var(--nb-border-strong)] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--nb-brass-soft)] text-[var(--nb-brass)]">
                  <AudioWaveform className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--nb-ink)]">
                    {lang === 'ar' ? 'موازن ديناميكي للصوت البشري' : 'Vocal Leveler (Dynamics)'}
                  </p>
                  <p className="text-xs text-[var(--nb-ink-muted)] truncate">
                    {lang === 'ar'
                      ? 'يوحّد ارتفاع الصوت ويبرز الهمس والوضوح'
                      : 'Evens out peaks and lifts soft vocal phrases'}
                  </p>
                </div>
              </div>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  compressorEnabled
                    ? 'bg-[var(--nb-accent)]'
                    : 'bg-[var(--nb-surface-muted)] border border-[var(--nb-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                    compressorEnabled
                      ? lang === 'ar'
                        ? '-translate-x-6'
                        : 'translate-x-6'
                      : lang === 'ar'
                      ? '-translate-x-1'
                      : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>

          {/* Subtle Keyboard Shortcuts Reference (Desktop) */}
          <div className="hidden sm:block pt-4 border-t border-[var(--nb-border)]">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--nb-ink-muted)] mb-2.5">
              <Keyboard className="h-3.5 w-3.5 text-[var(--nb-accent-text)]" />
              <span>{lang === 'ar' ? 'اختصارات لوحة المفاتيح' : 'Keyboard Shortcuts'}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[11px] text-[var(--nb-ink-muted)]">
              <div className="flex items-center justify-between rounded-lg bg-[var(--nb-canvas)]/70 border border-[var(--nb-border)] px-2.5 py-1.5">
                <span>{lang === 'ar' ? 'تشغيل' : 'Play'}</span>
                <kbd className="font-mono text-[10px] font-semibold text-[var(--nb-ink)]">Space</kbd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[var(--nb-canvas)]/70 border border-[var(--nb-border)] px-2.5 py-1.5">
                <span>{lang === 'ar' ? 'تقديم' : 'Seek'}</span>
                <kbd className="font-mono text-[10px] font-semibold text-[var(--nb-ink)]">← / →</kbd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[var(--nb-canvas)]/70 border border-[var(--nb-border)] px-2.5 py-1.5">
                <span>{lang === 'ar' ? 'كتم' : 'Mute'}</span>
                <kbd className="font-mono text-[10px] font-semibold text-[var(--nb-ink)]">M</kbd>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
