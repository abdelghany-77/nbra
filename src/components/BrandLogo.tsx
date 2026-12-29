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
  const imgClass = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <img
        src={APP_ICON_SRC}
        alt={t.brand}
        referrerPolicy="no-referrer"
        className={`${imgClass} object-cover border border-[var(--nb-border-strong)] shrink-0`}
      />
      <span className="font-display text-lg font-bold tracking-tight text-[var(--nb-ink)] leading-none">
        {t.brand}
      </span>
    </span>
  );
};
