import React from 'react';
import type { AppLanguage } from '../types/audio';
import { COPY } from '../utils/i18n';
import nabraAppIcon from '../assets/images/nabra_app_icon_1798575507602.jpg';

export const APP_ICON_SRC = nabraAppIcon;

interface BrandLogoProps {
  lang: AppLanguage;
  size?: 'sm' | 'md';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ lang, size = 'md' }) => {
  const t = COPY[lang];
  const imgClass = size === 'sm' ? 'h-8 w-8 rounded-xl' : 'h-9 w-9 rounded-xl';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <img
        src={APP_ICON_SRC}
        alt={t.brand}
        className={`${imgClass} object-cover ring-1 ring-slate-900/10 dark:ring-white/15 shadow-xs shrink-0`}
      />
      <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-none">
        {t.brand}
      </span>
    </span>
  );
};
