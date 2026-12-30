import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  FolderOpen,
  HardDrive,
  Heart,
  ListMusic,
  Loader2,
  Mic2,
  Play,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ActiveDownloadJob,
  AppLanguage,
  DownloadedTrackRecord,
  DurationBucket,
  SearchSortOption,
  SearchSourceFilter,
  StorageEnvironmentInfo,
  TrackCategory,
  UserPlaylist,
  VocalPurityLevel,
  VocalTrack,
} from '../types/audio';
import { CURATED_COLLECTIONS, HERO_STUDIO_IMAGE } from '../data/catalog';
import { fetchUniversalSuggestions } from '../services/universalSearch';
import { filterVocalTracks, formatFileSize } from '../utils/vocalFilter';
import { COPY } from '../utils/i18n';
import { TrackRow } from './TrackRow';

interface SharedTrackHandlers {
  lang: AppLanguage;
  currentTrackId: string | null;
  isPlaying: boolean;
  favorites: Set<string>;
  downloadedIds: Set<string>;
  activeJobs: Record<string, ActiveDownloadJob>;
  onPlayToggle: (track: VocalTrack, list?: VocalTrack[]) => void;
  onRequestDownload: (track: VocalTrack) => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToPlaylist: (track: VocalTrack) => void;
}

/* ============================================================================
 * 1. DISCOVER VIEW — Architectural Acoustic Sanctuary
 * ==========================================================================*/
interface DiscoverViewProps extends SharedTrackHandlers {
  tracks: VocalTrack[];
  purityFilter: VocalPurityLevel | 'all';
  categoryFilter: TrackCategory | 'all';
  onChangePurity: (p: VocalPurityLevel | 'all') => void;
  onChangeCategory: (c: TrackCategory | 'all') => void;
  onGoSearch: () => void;
  onPlayAll: () => void;
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  tracks,
  purityFilter,
  categoryFilter,
  onChangePurity,
  onChangeCategory,
  onGoSearch,
  onPlayAll,
  lang,
  currentTrackId,
  isPlaying,
  favorites,
  downloadedIds,
  activeJobs,
  onPlayToggle,
  onRequestDownload,
  onToggleFavorite,
  onAddToPlaylist,
}) => {
  const t = COPY[lang];
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="space-y-9">
      {/* Architectural Split Editorial Focal Hero */}
      <section className="grid grid-cols-1 xl:grid-cols-[1.15fr_1fr] items-stretch overflow-hidden rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)]">
        {/* Editorial Copy & Single Dominant Primary Action */}
        <div className="flex flex-col justify-between p-6 sm:p-8 order-2 xl:order-1">
          <div>
            <p className="text-xs font-medium text-[var(--nb-brass)] tracking-wide">
              {lang === 'ar'
                ? 'صوت بشري نقي · بدون موسيقى · تشغيل محلي أوفلاين'
                : 'Pure Human Voice · Zero Instruments · Local Offline Playback'}
            </p>
            <h1 className="mt-3 font-display text-2xl sm:text-3xl font-bold leading-tight text-[var(--nb-ink)]">
              {t.heroTitle}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--nb-ink-muted)] max-w-lg">
              {t.heroSubtitle}
            </p>
          </div>

          <div className="mt-6 pt-5 border-t border-[var(--nb-border)] flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onPlayAll}
              className="h-11 w-full sm:w-auto px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{t.heroPlayBtn}</span>
            </button>
            <button
              type="button"
              onClick={onGoSearch}
              className="h-11 w-full sm:w-auto px-5 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--nb-border-strong)] hover:bg-[var(--nb-surface-muted)] text-[var(--nb-ink)] text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="h-4 w-4 text-[var(--nb-accent-text)]" />
              <span>{t.heroSearchBtn}</span>
            </button>
          </div>
        </div>

        {/* Full-Bleed Architectural Studio Photograph */}
        <div className="relative min-h-[210px] sm:min-h-[240px] xl:min-h-full bg-[var(--nb-surface-muted)] order-1 xl:order-2">
          {!heroImgFailed ? (
            <img
              src={HERO_STUDIO_IMAGE}
              alt={t.heroTitle}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[var(--nb-surface-muted)] text-[var(--nb-accent-text)]">
              <Mic2 className="h-12 w-12 opacity-60" />
            </div>
          )}
        </div>
      </section>

      {/* Curated Acoustic Chapters — Editorial Gallery Grid */}
      <section aria-labelledby="collections-heading">
        <div className="flex items-baseline justify-between gap-4 mb-4">
          <h2 id="collections-heading" className="font-display text-lg font-bold text-[var(--nb-ink)]">
            {t.curatedCollections}
          </h2>
          {categoryFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onChangeCategory('all')}
              className="text-xs font-medium text-[var(--nb-accent-text)] hover:underline whitespace-nowrap"
            >
              {lang === 'ar' ? 'عرض جميع التصنيفات' : 'Show all collections'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {CURATED_COLLECTIONS.map((col, idx) => {
            const active = categoryFilter === col.category;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => onChangeCategory(active ? 'all' : col.category)}
                className={`group text-start rounded-2xl border p-2.5 transition-colors ${
                  active
                    ? 'border-[var(--nb-accent)] bg-[var(--nb-accent-soft)]'
                    : 'border-[var(--nb-border)] bg-[var(--nb-surface)] hover:border-[var(--nb-border-strong)]'
                }`}
              >
                <div className="aspect-square w-full overflow-hidden rounded-xl bg-[var(--nb-surface-muted)]">
                  <img
                    src={col.coverUrl}
                    alt={lang === 'ar' ? col.titleAr : col.titleEn}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="mt-3 px-0.5">
                  <p className="font-mono text-[11px] tabular-nums text-[var(--nb-brass)] font-medium">
                    {String(idx + 1).padStart(2, '0')}.
                  </p>
                  <p className="mt-0.5 truncate font-display text-sm font-semibold text-[var(--nb-ink)]">
                    {lang === 'ar' ? col.titleAr : col.titleEn}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-[var(--nb-ink-muted)]">
                    {lang === 'ar' ? col.subtitleAr : col.subtitleEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Verified Music-Free Studio Ledger + Purity Filter */}
      <section aria-labelledby="trending-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div>
            <h2 id="trending-heading" className="font-display text-lg font-bold text-[var(--nb-ink)]">
              {t.trendingVocals}
            </h2>
            <p className="text-xs text-[var(--nb-ink-muted)] mt-0.5 font-mono tabular-nums">
              {tracks.length}{' '}
              <span className="font-sans">
                {lang === 'ar' ? 'مقطع موثّق بدون موسيقى' : 'verified music-free tracks'}
              </span>
            </p>
          </div>

          <div
            className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-xl bg-[var(--nb-surface-muted)] p-1 w-full sm:w-auto"
            role="group"
            aria-label={lang === 'ar' ? 'تصفية نقاء الصوت' : 'Filter vocal purity'}
          >
            {(
              [
                { id: 'all', label: t.filterAll },
                { id: 'pure-vocal', label: t.filterPure },
                { id: 'vocal-chorus', label: t.filterChorus },
                { id: 'spoken-poetry', label: t.filterPoetry },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangePurity(opt.id)}
                className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap text-center transition-colors ${
                  purityFilter === opt.id
                    ? 'bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-xs font-semibold'
                    : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[var(--nb-border)] rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] overflow-hidden">
          {tracks.length > 0 ? (
            tracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                lang={lang}
                isCurrent={currentTrackId === track.id}
                isPlaying={isPlaying}
                isFavorite={favorites.has(track.id)}
                isDownloaded={downloadedIds.has(track.id)}
                downloadJob={activeJobs[track.id]}
                onPlayToggle={(tr) => onPlayToggle(tr, tracks)}
                onRequestDownload={onRequestDownload}
                onToggleFavorite={onToggleFavorite}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))
          ) : (
            <div className="py-12 text-center text-sm text-[var(--nb-ink-muted)]">
              {t.searchEmpty}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

/* ============================================================================
 * 2. SEARCH VIEW — Command-First Universal Strict Vocal Search
 * ==========================================================================*/
interface SearchViewProps extends SharedTrackHandlers {
  query: string;
  purityFilter: VocalPurityLevel | 'all';
  languageFilter: 'all' | 'ar' | 'en';
  durationFilter: DurationBucket;
  sourceFilter: SearchSourceFilter;
  sortBy: SearchSortOption;
  customBlockedTerms: string[];
  results: VocalTrack[];
  loading: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  error: string | null;
  blockedTermsRemoved: string[];
  correctedQuery?: string | null;
  liveSourceCount: number;
  filteredOutCount: number;
  onQueryChange: (q: string) => void;
  onPurityChange: (p: VocalPurityLevel | 'all') => void;
  onLanguageFilterChange: (l: 'all' | 'ar' | 'en') => void;
  onDurationFilterChange: (d: DurationBucket) => void;
  onSourceFilterChange: (s: SearchSourceFilter) => void;
  onSortByChange: (s: SearchSortOption) => void;
  onAddCustomBlockedTerm: (term: string) => void;
  onRemoveCustomBlockedTerm: (term: string) => void;
  onResetFilters: () => void;
  onBatchDownload: (tracks: VocalTrack[]) => void;
  onSubmitSearch: (overrideQuery?: string, overridePurity?: VocalPurityLevel | 'all') => void;
}

const QUICK_SUGGESTIONS_AR = [
  'كلام فرسان ويجز',
  'عمرو دياب',
  'ماهر زين',
  'رمضان',
  'أكابيلا',
  'قصيدة',
];

const QUICK_SUGGESTIONS_EN = [
  'Wegz',
  'Maher Zain',
  'Ramadan',
  'Acapella',
  'Vocals Only',
  'Poetry',
];

export const SearchView: React.FC<SearchViewProps> = ({
  query,
  purityFilter,
  languageFilter,
  durationFilter,
  sourceFilter,
  sortBy,
  customBlockedTerms,
  results,
  loading,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  error,
  blockedTermsRemoved,
  correctedQuery,
  liveSourceCount,
  filteredOutCount,
  onQueryChange,
  onPurityChange,
  onLanguageFilterChange,
  onDurationFilterChange,
  onSourceFilterChange,
  onSortByChange,
  onAddCustomBlockedTerm,
  onRemoveCustomBlockedTerm,
  onResetFilters,
  onBatchDownload,
  onSubmitSearch,
  lang,
  currentTrackId,
  isPlaying,
  favorites,
  downloadedIds,
  activeJobs,
  onPlayToggle,
  onRequestDownload,
  onToggleFavorite,
  onAddToPlaylist,
}) => {
  const t = COPY[lang];
  const suggestions = lang === 'ar' ? QUICK_SUGGESTIONS_AR : QUICK_SUGGESTIONS_EN;
  // Closed by default so live search results appear immediately above the fold without vertical bloat
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [newBlockedTerm, setNewBlockedTerm] = useState('');
  const [blockedInputError, setBlockedInputError] = useState<string | null>(null);
  const [autoSuggestions, setAutoSuggestions] = useState<string[]>([]);
  const [showAutoSuggestions, setShowAutoSuggestions] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setAutoSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const list = await fetchUniversalSuggestions(trimmed);
        if (!cancelled) {
          setAutoSuggestions(list);
        }
      } catch {
        // Ignore transient suggest errors
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowAutoSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const visibleResults = useMemo(
    () =>
      filterVocalTracks(results, {
        purity: purityFilter,
        language: languageFilter,
        durationBucket: durationFilter,
        sourceFilter,
        sortBy,
        downloadedIds,
        extraBlockedTerms: customBlockedTerms,
      }),
    [
      results,
      purityFilter,
      languageFilter,
      durationFilter,
      sourceFilter,
      sortBy,
      downloadedIds,
      customBlockedTerms,
    ]
  );

  const downloadableCount = visibleResults.filter((tr) => !downloadedIds.has(tr.id)).length;
  const activeAdvancedCount =
    (languageFilter !== 'all' ? 1 : 0) +
    (durationFilter !== 'all' ? 1 : 0) +
    (sourceFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'relevance' ? 1 : 0);
  const hasAnyActiveFilter = activeAdvancedCount > 0 || purityFilter !== 'all';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowAutoSuggestions(false);
    onSubmitSearch();
  };

  const handleAddExclusion = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newBlockedTerm.trim();
    if (cleaned.length < 2) {
      setBlockedInputError(
        lang === 'ar'
          ? 'أدخل كلمة من حرفين على الأقل لحجبها'
          : 'Enter at least 2 characters to exclude'
      );
      return;
    }
    setBlockedInputError(null);
    onAddCustomBlockedTerm(cleaned);
    setNewBlockedTerm('');
  };

  return (
    <div className="space-y-4">
      {/* Compact Editorial Header */}
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--nb-ink)]">
          {t.navSearch}
        </h1>
        <p className="mt-0.5 text-xs sm:text-sm text-[var(--nb-ink-muted)]">
          {lang === 'ar'
            ? 'ابحث عن أي أغنية أو نشيد — يتم جلب النسخ بدون موسيقى والأكابيلا فقط.'
            : 'Search any song or artist — returns strictly music-free and vocal-only versions.'}
        </p>
      </div>

      {/* Primary Command Search Form + Smart Autocomplete (Single Row on Mobile & Desktop) */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div ref={searchBoxRef} className="relative flex-1 min-w-0">
          <label htmlFor="vocal-search-input" className="sr-only">
            {t.searchPlaceholder}
          </label>
          <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3.5 h-4 w-4 text-[var(--nb-ink-subtle)]" />
          <input
            id="vocal-search-input"
            type="search"
            autoComplete="off"
            value={query}
            onFocus={() => setShowAutoSuggestions(true)}
            onChange={(e) => {
              onQueryChange(e.target.value);
              setShowAutoSuggestions(true);
            }}
            placeholder={t.searchPlaceholder}
            className="h-11 sm:h-12 w-full rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-surface)] ps-10 pe-3 text-sm text-[var(--nb-ink)] placeholder:text-[var(--nb-ink-subtle)] focus:border-[var(--nb-accent)] focus:outline-none transition-colors"
          />

          {showAutoSuggestions && autoSuggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label={lang === 'ar' ? 'اقتراحات البحث الذكي' : 'Smart search suggestions'}
              className="absolute start-0 end-0 top-full mt-1.5 z-30 rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-surface)] shadow-xl overflow-hidden divide-y divide-[var(--nb-border)]"
            >
              {autoSuggestions.map((item) => (
                <li key={item}>
                  <button
                    type="button"
                    onClick={() => {
                      onQueryChange(item);
                      setShowAutoSuggestions(false);
                      onSubmitSearch(item, purityFilter);
                    }}
                    className="flex w-full items-center gap-3 min-h-[44px] px-4 py-2.5 text-start text-sm text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
                  >
                    <Search className="h-3.5 w-3.5 shrink-0 text-[var(--nb-accent-text)]" />
                    <span className="truncate">{item}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-11 sm:h-12 px-4 sm:px-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          <span className="hidden sm:inline">{t.searchAction}</span>
          <span className="sm:hidden">{lang === 'ar' ? 'بحث' : 'Go'}</span>
        </button>
      </form>

      {/* Single-Row Scrollable Quick Search Suggestions */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {suggestions.map((term) => (
          <button
            key={term}
            type="button"
            onClick={() => {
              onQueryChange(term);
              onSubmitSearch(term, purityFilter);
            }}
            className="h-8 px-3 rounded-lg border border-[var(--nb-border)] bg-[var(--nb-surface)] text-xs font-medium text-[var(--nb-ink-muted)] hover:border-[var(--nb-accent)] hover:text-[var(--nb-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            {term}
          </button>
        ))}
      </div>

      {/* Inline Single-Row Purity Bar + Collapsible Advanced Filters Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div
          className="flex items-center gap-1 rounded-xl bg-[var(--nb-surface-muted)] p-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label={lang === 'ar' ? 'مستوى النقاء الصوتي' : 'Vocal purity level'}
        >
          {(
            [
              { id: 'all', label: t.filterAll },
              { id: 'pure-vocal', label: t.filterPure },
              { id: 'vocal-chorus', label: t.filterChorus },
              { id: 'spoken-poetry', label: t.filterPoetry },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onPurityChange(opt.id);
                onSubmitSearch(query, opt.id);
              }}
              className={`h-8 sm:h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 text-center transition-colors ${
                purityFilter === opt.id
                  ? 'bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-xs font-semibold'
                  : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="h-9 px-2.5 text-xs font-medium text-[var(--nb-accent-text)] hover:underline whitespace-nowrap"
            >
              {lang === 'ar' ? 'إعادة ضبط' : 'Reset'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            aria-expanded={showAdvancedFilters}
            className={`h-9 sm:h-10 px-3.5 inline-flex items-center gap-2 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              showAdvancedFilters || activeAdvancedCount > 0
                ? 'border-[var(--nb-accent)] bg-[var(--nb-accent-soft)] text-[var(--nb-accent-text)]'
                : 'border-[var(--nb-border-strong)] bg-[var(--nb-surface)] text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {lang === 'ar' ? 'فلاتر الصوت الصافي' : 'Vocal Filters'}
              {activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                showAdvancedFilters ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Collapsible Multi-Dimensional Filter & Exclusion Guard Drawer */}
      {showAdvancedFilters && (
        <section
          aria-label={lang === 'ar' ? 'إعدادات التصفية الصوتية الصارمة' : 'Strict vocal filtering controls'}
          className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="filter-lang-select"
                className="block text-[11px] font-medium text-[var(--nb-ink-muted)] mb-1"
              >
                {lang === 'ar' ? 'اللغة' : 'Language'}
              </label>
              <select
                id="filter-lang-select"
                value={languageFilter}
                onChange={(e) => onLanguageFilterChange(e.target.value as 'all' | 'ar' | 'en')}
                className="h-10 w-full rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-canvas)] px-3 text-xs font-medium text-[var(--nb-ink)] focus:border-[var(--nb-accent)] focus:outline-none"
              >
                <option value="all">{lang === 'ar' ? 'جميع اللغات' : 'All languages'}</option>
                <option value="ar">{lang === 'ar' ? 'العربية فقط' : 'Arabic only'}</option>
                <option value="en">{lang === 'ar' ? 'الإنجليزية فقط' : 'English only'}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-duration-select"
                className="block text-[11px] font-medium text-[var(--nb-ink-muted)] mb-1"
              >
                {lang === 'ar' ? 'مدة المقطع' : 'Duration'}
              </label>
              <select
                id="filter-duration-select"
                value={durationFilter}
                onChange={(e) => onDurationFilterChange(e.target.value as DurationBucket)}
                className="h-10 w-full rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-canvas)] px-3 text-xs font-medium text-[var(--nb-ink)] focus:border-[var(--nb-accent)] focus:outline-none"
              >
                <option value="all">{lang === 'ar' ? 'أي مدة' : 'Any length'}</option>
                <option value="short">{lang === 'ar' ? 'قصير (أقل من 3:15)' : 'Short (< 3:15)'}</option>
                <option value="medium">{lang === 'ar' ? 'متوسط (3:15 - 3:50)' : 'Medium (3:15–3:50)'}</option>
                <option value="long">{lang === 'ar' ? 'طويل (+3:50)' : 'Long (> 3:50)'}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-source-select"
                className="block text-[11px] font-medium text-[var(--nb-ink-muted)] mb-1"
              >
                {lang === 'ar' ? 'مصدر الصوت' : 'Audio Source'}
              </label>
              <select
                id="filter-source-select"
                value={sourceFilter}
                onChange={(e) => onSourceFilterChange(e.target.value as SearchSourceFilter)}
                className="h-10 w-full rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-canvas)] px-3 text-xs font-medium text-[var(--nb-ink)] focus:border-[var(--nb-accent)] focus:outline-none"
              >
                <option value="all">{lang === 'ar' ? 'الكل (يوتيوب + ساوند كلاود + المكتبة)' : 'All sources'}</option>
                <option value="youtube">{lang === 'ar' ? 'يوتيوب بدون موسيقى' : 'YouTube (Vocals Only)'}</option>
                <option value="soundcloud">{lang === 'ar' ? 'ساوند كلاود — تحميل مباشر' : 'SoundCloud (Direct Download)'}</option>
                <option value="catalog">{lang === 'ar' ? 'المكتبة الصافية الموثقة' : 'Verified Studio Catalog'}</option>
                <option value="archive">{lang === 'ar' ? 'الأرشيف المباشر' : 'Live Internet Archive'}</option>
                <option value="offline-only">{lang === 'ar' ? 'المحملة محلياً فقط' : 'Downloaded Offline Only'}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-sort-select"
                className="block text-[11px] font-medium text-[var(--nb-ink-muted)] mb-1"
              >
                {lang === 'ar' ? 'الترتيب حسب' : 'Sort By'}
              </label>
              <select
                id="filter-sort-select"
                value={sortBy}
                onChange={(e) => onSortByChange(e.target.value as SearchSortOption)}
                className="h-10 w-full rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-canvas)] px-3 text-xs font-medium text-[var(--nb-ink)] focus:border-[var(--nb-accent)] focus:outline-none"
              >
                <option value="relevance">{lang === 'ar' ? 'الأكثر تطابقاً' : 'Best match'}</option>
                <option value="offline-first">{lang === 'ar' ? 'المحملة محلياً أولاً' : 'Offline saved first'}</option>
                <option value="bitrate-desc">{lang === 'ar' ? 'أعلى جودة صوت' : 'Highest bitrate'}</option>
                <option value="duration-asc">{lang === 'ar' ? 'الأقصر أولاً' : 'Shortest first'}</option>
                <option value="duration-desc">{lang === 'ar' ? 'الأطول أولاً' : 'Longest first'}</option>
              </select>
            </div>
          </div>

          {/* Custom Excluded Musical Keywords Guard */}
          <div className="pt-3.5 border-t border-[var(--nb-border)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-[var(--nb-ink-muted)]">
                <span className="font-semibold text-[var(--nb-ink)]">
                  {lang === 'ar' ? 'كلمات محظورة إضافية:' : 'Custom blocked terms:'}
                </span>{' '}
                {customBlockedTerms.length > 0 ? (
                  <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 ms-1">
                    {customBlockedTerms.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => onRemoveCustomBlockedTerm(term)}
                        aria-label={`${lang === 'ar' ? 'إزالة كلمة محظورة' : 'Remove blocked term'} ${term}`}
                        className="inline-flex items-center gap-1 text-xs font-mono text-[var(--nb-accent-text)] hover:text-red-500 transition-colors"
                      >
                        <span>{term}</span>
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                  </span>
                ) : (
                  <span className="text-[var(--nb-ink-subtle)]">
                    {lang === 'ar' ? 'الحجب الافتراضي للآلات مفعّل' : 'Default instrument guard active'}
                  </span>
                )}
              </div>

              <form onSubmit={handleAddExclusion} className="flex items-center gap-2 shrink-0">
                <label htmlFor="custom-block-input" className="sr-only">
                  {lang === 'ar' ? 'إضافة كلمة محظورة' : 'Add custom excluded word'}
                </label>
                <input
                  id="custom-block-input"
                  type="text"
                  value={newBlockedTerm}
                  onChange={(e) => {
                    setNewBlockedTerm(e.target.value);
                    if (blockedInputError) setBlockedInputError(null);
                  }}
                  placeholder={lang === 'ar' ? 'احجب كلمة (مثلاً: إيقاع)' : 'Exclude word (e.g. drums)'}
                  className="h-9 w-44 rounded-lg border border-[var(--nb-border-strong)] bg-[var(--nb-canvas)] px-3 text-xs text-[var(--nb-ink)] placeholder:text-[var(--nb-ink-subtle)] focus:border-[var(--nb-accent)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg border border-[var(--nb-border-strong)] bg-[var(--nb-surface-muted)] hover:bg-[var(--nb-surface-hover)] text-xs font-medium text-[var(--nb-ink)] whitespace-nowrap transition-colors"
                >
                  {lang === 'ar' ? 'إضافة حجب' : 'Exclude'}
                </button>
              </form>
            </div>
            {blockedInputError && (
              <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{blockedInputError}</p>
            )}
          </div>
        </section>
      )}

      {/* Smart Automatic Spell-Correction Banner */}
      {correctedQuery && (
        <div
          role="status"
          data-testid="spell-correction-banner"
          className="flex items-center gap-2.5 rounded-xl border border-[var(--nb-accent)]/30 bg-[var(--nb-accent-soft)] px-4 py-3 text-sm text-[var(--nb-ink)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--nb-accent-text)]" />
          <p className="truncate">
            {lang === 'ar'
              ? 'تم تصحيح البحث إملائياً تلقائياً إلى:'
              : 'Automatically corrected spelling to:'}{' '}
            <span className="font-bold text-[var(--nb-accent-text)]">{correctedQuery}</span>
          </p>
        </div>
      )}

      {/* Strict No-Music Guard Notice when musical terms were blocked */}
      {blockedTermsRemoved.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-[var(--nb-brass)]/35 bg-[var(--nb-brass-soft)] p-4 text-sm text-[var(--nb-ink)]"
        >
          <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-[var(--nb-brass)] mt-0.5" />
          <div>
            <p className="font-semibold">{t.searchGuardTitle}</p>
            <p className="mt-0.5 text-xs text-[var(--nb-ink-muted)]">
              {t.searchGuardBody}{' '}
              <span className="font-mono font-semibold text-[var(--nb-ink)]">
                {blockedTermsRemoved.join(' · ')}
              </span>
            </p>
          </div>
        </div>
      )}

      {/* Result Summary Bar + Batch Offline Download CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[var(--nb-ink-muted)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--nb-ink)]">
            <ShieldCheck className="h-4 w-4 text-[var(--nb-accent-text)] shrink-0" />
            <span className="font-mono tabular-nums">{visibleResults.length}</span>
            <span>{lang === 'ar' ? 'نتيجة صافية' : 'pure vocal matches'}</span>
          </span>
          {liveSourceCount > 0 && (
            <span className="text-[var(--nb-ink-muted)]">
              <span className="font-mono tabular-nums">+{liveSourceCount}</span>{' '}
              {lang === 'ar' ? 'مباشر' : 'live'}
            </span>
          )}
          {filteredOutCount > 0 && (
            <span className="text-[var(--nb-ink-subtle)]">
              {lang === 'ar'
                ? `استُبعد ${filteredOutCount} بموسيقى`
                : `${filteredOutCount} musical filtered`}
            </span>
          )}
        </div>

        {downloadableCount > 0 && (
          <button
            type="button"
            onClick={() => onBatchDownload(visibleResults.filter((tr) => !downloadedIds.has(tr.id)))}
            className="h-9 px-3.5 self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl bg-[var(--nb-accent-soft)] hover:bg-[var(--nb-accent)]/20 text-[var(--nb-accent-text)] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {lang === 'ar'
                ? `حفظ الكل محلياً (${downloadableCount})`
                : `Save All Offline (${downloadableCount})`}
            </span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Results Ledger */}
      <div className="divide-y divide-[var(--nb-border)] rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] overflow-hidden">
        {loading ? (
          <div className="divide-y divide-[var(--nb-border)]">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="flex items-center gap-3.5 px-3 py-3 animate-pulse">
                <div className="h-12 w-12 rounded-lg bg-[var(--nb-surface-muted)]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/5 rounded bg-[var(--nb-surface-muted)]" />
                  <div className="h-3 w-3/5 rounded bg-[var(--nb-surface-muted)]/60" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleResults.length > 0 ? (
          visibleResults.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              lang={lang}
              isCurrent={currentTrackId === track.id}
              isPlaying={isPlaying}
              isFavorite={favorites.has(track.id)}
              isDownloaded={downloadedIds.has(track.id)}
              downloadJob={activeJobs[track.id]}
              onPlayToggle={(tr) => onPlayToggle(tr, visibleResults)}
              onRequestDownload={onRequestDownload}
              onToggleFavorite={onToggleFavorite}
              onAddToPlaylist={onAddToPlaylist}
            />
          ))
        ) : (
          <div className="py-14 px-6 text-center">
            <Mic2 className="mx-auto h-9 w-9 text-[var(--nb-ink-subtle)]" />
            <p className="mt-3 text-sm text-[var(--nb-ink-muted)]">{t.searchEmpty}</p>
          </div>
        )}
      </div>

      {/* Load More Paginated Pure Vocal Results */}
      {hasMore && !loading && visibleResults.length > 0 && onLoadMore && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            data-testid="load-more-search-btn"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="h-12 w-full sm:w-auto sm:min-w-[280px] px-6 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--nb-accent)]/40 bg-[var(--nb-accent-soft)] hover:bg-[var(--nb-accent)]/18 disabled:opacity-60 text-[var(--nb-accent-text)] text-sm font-semibold transition-colors whitespace-nowrap"
          >
            {loadingMore ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>
              {loadingMore
                ? lang === 'ar'
                  ? 'جاري جلب المزيد من النتائج الصافية...'
                  : 'Loading more pure vocal results...'
                : lang === 'ar'
                ? 'عرض المزيد من النتائج الصافية'
                : 'Load More Pure Vocal Results'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. DOWNLOADS VIEW — Offline Local Storage Vault
 * ==========================================================================*/
interface DownloadsViewProps extends SharedTrackHandlers {
  downloads: DownloadedTrackRecord[];
  storageInfo: StorageEnvironmentInfo | null;
  onExportDisk: (trackId: string) => void;
  onDeleteDownload: (trackId: string) => void;
  onClearAllDownloads: () => void;
  onRequestNativePermission: () => void;
  onGoDiscover: () => void;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  downloads,
  storageInfo,
  onExportDisk,
  onDeleteDownload,
  onClearAllDownloads,
  onRequestNativePermission,
  onGoDiscover,
  lang,
  currentTrackId,
  isPlaying,
  favorites,
  downloadedIds,
  activeJobs,
  onPlayToggle,
  onRequestDownload,
  onToggleFavorite,
  onAddToPlaylist,
}) => {
  const t = COPY[lang];
  const [offlineFilter, setOfflineFilter] = useState<VocalPurityLevel | 'all'>('all');
  const [offlineQuery, setOfflineQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const totalBytes = downloads.reduce((acc, rec) => acc + (rec.sizeBytes || 0), 0);
  const runningJobs = Object.values(activeJobs).filter(
    (j) => j.status === 'queued' || j.status === 'downloading' || j.status === 'saving'
  );

  const filteredDownloads = useMemo(() => {
    const q = offlineQuery.trim().toLowerCase();
    return downloads.filter((rec) => {
      if (offlineFilter !== 'all' && rec.track.purity !== offlineFilter) return false;
      if (!q) return true;
      return (
        rec.track.title.toLowerCase().includes(q) ||
        rec.track.artist.toLowerCase().includes(q) ||
        (rec.nativeRelativePath ?? '').toLowerCase().includes(q)
      );
    });
  }, [downloads, offlineFilter, offlineQuery]);

  const downloadedTracksList = filteredDownloads.map((d) => d.track);
  const usagePercent =
    storageInfo?.quotaBytes && storageInfo.quotaBytes > 0
      ? Math.min(100, Math.max(totalBytes > 0 ? 2 : 0, (totalBytes / storageInfo.quotaBytes) * 100))
      : totalBytes > 0
      ? Math.min(100, Math.max(4, (totalBytes / (500 * 1024 * 1024)) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--nb-ink)]">
            {t.downloadsTitle}
          </h1>
          <p className="mt-1 text-sm text-[var(--nb-ink-muted)]">{t.downloadsSubtitle}</p>
        </div>
        {downloadedTracksList.length > 0 && (
          <button
            type="button"
            onClick={() => onPlayToggle(downloadedTracksList[0], downloadedTracksList)}
            className="h-11 px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>
              {lang === 'ar'
                ? `تشغيل المحملات أوفلاين (${downloadedTracksList.length})`
                : `Play All Offline (${downloadedTracksList.length})`}
            </span>
          </button>
        )}
      </div>

      {/* Capacitor Filesystem & Local Storage Overview */}
      <section className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--nb-accent-soft)] text-[var(--nb-accent-text)]">
              {storageInfo?.isNative ? (
                <Smartphone className="h-5 w-5" />
              ) : (
                <HardDrive className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--nb-ink)]">
                {lang === 'ar'
                  ? 'التحميلات المحفوظة على جهازك'
                  : 'Saved Offline on Your Device'}
              </p>
              <p className="mt-0.5 truncate text-xs text-[var(--nb-ink-muted)]">
                {storageInfo?.isNative
                  ? storageInfo.directoryPath
                  : lang === 'ar'
                  ? 'جميع مقاطعك المحملة متاحة للاستماع الفوري بدون إنترنت'
                  : 'All saved tracks are ready for instant offline playback'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-end">
              <p className="text-[11px] text-[var(--nb-ink-muted)]">{t.storageUsed}</p>
              <p className="font-mono text-sm font-bold tabular-nums text-[var(--nb-ink)]">
                {formatFileSize(totalBytes)} · {downloads.length}{' '}
                <span className="font-sans font-medium">{lang === 'ar' ? 'ملف' : 'files'}</span>
              </p>
            </div>

            {storageInfo?.isNative && storageInfo.permissionState !== 'granted' && (
              <button
                type="button"
                onClick={onRequestNativePermission}
                className="h-10 px-3.5 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white text-xs font-semibold whitespace-nowrap"
              >
                {lang === 'ar' ? 'تفعيل إذن التخزين' : 'Grant Storage Access'}
              </button>
            )}
          </div>
        </div>

        {/* Storage Usage Rail */}
        <div className="space-y-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--nb-surface-muted)]">
            <div
              className="h-full rounded-full bg-[var(--nb-accent)] transition-all duration-300"
              style={{ width: `${usagePercent}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--nb-ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--nb-accent-text)]" />
              <span>
                {lang === 'ar'
                  ? 'مرتّبة تلقائياً حسب نوع الصوت (صافي · أكابيلا · إلقاء)'
                  : 'Auto-organized by vocal style (Pure · Acapella · Poetry)'}
              </span>
            </span>

            {downloads.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="text-[var(--nb-ink-muted)] hover:text-red-500 transition-colors"
              >
                {lang === 'ar' ? 'تفريغ جميع التحميلات' : 'Clear all downloads'}
              </button>
            )}

            {confirmClear && (
              <div className="flex items-center gap-2">
                <span className="text-red-600 dark:text-red-400 font-medium">
                  {lang === 'ar' ? 'تأكيد حذف الكل؟' : 'Delete all local files?'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllDownloads();
                    setConfirmClear(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold"
                >
                  {lang === 'ar' ? 'نعم، احذف' : 'Yes, clear'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--nb-surface-muted)] text-[var(--nb-ink)]"
                >
                  {t.cancel}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Active Download Queue */}
      {runningJobs.length > 0 && (
        <section className="rounded-2xl border border-[var(--nb-accent)]/30 bg-[var(--nb-accent-soft)] p-4 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--nb-accent-text)]">
            {t.activeQueue} ({runningJobs.length})
          </h2>
          {runningJobs.map((job) => (
            <div key={job.trackId} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--nb-ink)]">
                <span className="truncate font-medium">{job.title}</span>
                <span className="font-mono tabular-nums">{job.progress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--nb-surface-muted)]">
                <div
                  className="h-full bg-[var(--nb-accent)] transition-all duration-150"
                  style={{ width: `${Math.max(8, job.progress)}%` }}
                />
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Offline Downloads Quick Search & Filter */}
      {downloads.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <label htmlFor="offline-search-input" className="sr-only">
              {lang === 'ar' ? 'ابحث في التحميلات المحلية' : 'Search offline downloads'}
            </label>
            <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3.5 h-4 w-4 text-[var(--nb-ink-subtle)]" />
            <input
              id="offline-search-input"
              type="search"
              value={offlineQuery}
              onChange={(e) => setOfflineQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث داخل ملفاتك المحملة...' : 'Filter local files...'}
              className="h-10 w-full rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-surface)] ps-10 pe-3 text-xs text-[var(--nb-ink)] placeholder:text-[var(--nb-ink-subtle)] focus:border-[var(--nb-accent)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-xl bg-[var(--nb-surface-muted)] p-1 w-full sm:w-auto">
            {(
              [
                { id: 'all', label: t.filterAll },
                { id: 'pure-vocal', label: t.filterPure },
                { id: 'vocal-chorus', label: t.filterChorus },
                { id: 'spoken-poetry', label: t.filterPoetry },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOfflineFilter(opt.id)}
                className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap text-center transition-colors ${
                  offlineFilter === opt.id
                    ? 'bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-xs font-semibold'
                    : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Downloaded Tracks Ledger */}
      <div className="divide-y divide-[var(--nb-border)] rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] overflow-hidden">
        {filteredDownloads.length > 0 ? (
          filteredDownloads.map((rec, idx) => (
            <div key={rec.id}>
              <TrackRow
                track={rec.track}
                index={idx}
                lang={lang}
                isCurrent={currentTrackId === rec.track.id}
                isPlaying={isPlaying}
                isFavorite={favorites.has(rec.track.id)}
                isDownloaded={downloadedIds.has(rec.track.id)}
                downloadJob={activeJobs[rec.track.id]}
                downloadedSizeBytes={rec.sizeBytes}
                onPlayToggle={(tr) => onPlayToggle(tr, downloadedTracksList)}
                onRequestDownload={onRequestDownload}
                onToggleFavorite={onToggleFavorite}
                onAddToPlaylist={onAddToPlaylist}
                onExportDisk={onExportDisk}
                onDeleteDownload={onDeleteDownload}
              />
              {storageInfo?.isNative && rec.nativeRelativePath && (
                <p
                  className="px-4 pb-2.5 text-[11px] font-mono text-[var(--nb-ink-subtle)] truncate"
                  dir="ltr"
                >
                  Documents/{rec.nativeRelativePath}
                </p>
              )}
            </div>
          ))
        ) : (
          <div className="py-16 px-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--nb-surface-muted)] text-[var(--nb-ink-subtle)]">
              <Download className="h-5 w-5" />
            </div>
            <p className="mt-3 max-w-sm mx-auto text-sm text-[var(--nb-ink-muted)]">
              {downloads.length > 0
                ? lang === 'ar'
                  ? 'لا توجد ملفات محملة مطابقة لهذا الفلتر.'
                  : 'No downloaded files match this filter.'
                : t.downloadsEmpty}
            </p>
            {downloads.length === 0 && (
              <button
                type="button"
                onClick={onGoDiscover}
                className="mt-5 h-11 px-5 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white text-sm font-semibold transition-colors"
              >
                {lang === 'ar' ? 'تصفح الأناشيد الصافية' : 'Browse Vocal Tracks'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. LIBRARY VIEW — Saved Downloads, Custom Playlists & Favorites
 * ==========================================================================*/
interface LibraryViewProps extends SharedTrackHandlers {
  allTracksMap: Map<string, VocalTrack>;
  downloads: DownloadedTrackRecord[];
  localImports: DownloadedTrackRecord[];
  playlists: UserPlaylist[];
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onTriggerLocalImport: () => void;
  onOpenSettings: () => void;
  onExportDisk: (trackId: string) => void;
  onDeleteDownload: (trackId: string) => void;
}

const AUTO_DOWNLOADS_PLAYLIST_ID = '__auto_downloads__';

export const LibraryView: React.FC<LibraryViewProps> = ({
  allTracksMap,
  downloads,
  localImports,
  playlists,
  onCreatePlaylist,
  onDeletePlaylist,
  onTriggerLocalImport,
  onOpenSettings,
  onExportDisk,
  onDeleteDownload,
  lang,
  currentTrackId,
  isPlaying,
  favorites,
  downloadedIds,
  activeJobs,
  onPlayToggle,
  onRequestDownload,
  onToggleFavorite,
  onAddToPlaylist,
}) => {
  const t = COPY[lang];
  const [subTab, setSubTab] = useState<'saved' | 'playlists' | 'favorites'>('saved');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);

  const favoriteTracks = Array.from(favorites)
    .map((id) => allTracksMap.get(id))
    .filter((tr): tr is VocalTrack => Boolean(tr));

  const savedTracksList = useMemo(() => downloads.map((d) => d.track), [downloads]);

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (trimmed.length < 2) {
      setPlaylistError(
        lang === 'ar'
          ? 'يرجى إدخال اسم قائمة من حرفين على الأقل.'
          : 'Please enter a playlist name with at least 2 characters.'
      );
      return;
    }
    setPlaylistError(null);
    onCreatePlaylist(trimmed);
    setNewPlaylistName('');
  };

  const isAutoDownloadsSelected =
    selectedPlaylistId === AUTO_DOWNLOADS_PLAYLIST_ID ||
    (selectedPlaylistId === null && downloads.length > 0 && playlists.length === 0);

  const activeCustomPlaylist = isAutoDownloadsSelected
    ? null
    : playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0] ?? null;

  const activePlaylistTitle = isAutoDownloadsSelected
    ? lang === 'ar'
      ? 'التحميلات المحفوظة (تلقائي)'
      : 'Saved Downloads (Auto)'
    : activeCustomPlaylist?.name ?? '';

  const activePlaylistTracks = isAutoDownloadsSelected
    ? savedTracksList
    : activeCustomPlaylist
    ? activeCustomPlaylist.trackIds
        .map((id) => allTracksMap.get(id))
        .filter((tr): tr is VocalTrack => Boolean(tr))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--nb-ink)]">
            {t.libraryTitle}
          </h1>
          <p className="mt-1 text-sm text-[var(--nb-ink-muted)]">
            {lang === 'ar'
              ? 'جميع مقاطعك المحملة، قوائم التشغيل، المفضلة، وملفات جهازك في مكان واحد.'
              : 'All your downloaded vocals, custom playlists, favorites, and device files in one place.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="h-11 px-4 inline-flex items-center gap-2 rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-surface)] text-sm font-medium text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Settings className="h-4 w-4 text-[var(--nb-accent-text)]" />
          <span>{t.settingsTitle}</span>
        </button>
      </div>

      {/* Segmented Library Switcher */}
      <div
        className="inline-grid grid-cols-3 gap-1 rounded-xl bg-[var(--nb-surface-muted)] p-1 w-full sm:w-auto"
        role="tablist"
      >
        {(
          [
            {
              id: 'saved',
              label: `${lang === 'ar' ? 'المحفوظات' : 'Saved'} (${downloads.length})`,
            },
            {
              id: 'playlists',
              label: `${t.playlistsTab} (${playlists.length + 1})`,
            },
            {
              id: 'favorites',
              label: `${t.favoritesTab} (${favoriteTracks.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`h-10 px-3 sm:px-4 rounded-lg text-xs font-medium whitespace-nowrap truncate transition-colors ${
              subTab === tab.id
                ? 'bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-xs font-semibold'
                : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sub-tab: All Saved Downloads & Local Device Audio */}
      {subTab === 'saved' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
            <div className="flex items-center gap-3 min-w-0">
              <FolderOpen className="h-5 w-5 text-[var(--nb-accent-text)] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--nb-ink)]">
                  {lang === 'ar'
                    ? `محفوظاتك على الجهاز (${downloads.length})`
                    : `Saved on Your Device (${downloads.length})`}
                </p>
                <p className="text-xs text-[var(--nb-ink-muted)]">
                  {lang === 'ar'
                    ? `تضم تلقائياً كل ما تحمله من التطبيق بالإضافة إلى ${localImports.length} ملف مستورد`
                    : `Automatically includes every downloaded track plus ${localImports.length} imported files`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {savedTracksList.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPlayToggle(savedTracksList[0], savedTracksList)}
                  className="h-10 px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{lang === 'ar' ? 'تشغيل الكل' : 'Play All'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onTriggerLocalImport}
                className="h-10 px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-surface-muted)] hover:bg-[var(--nb-surface-hover)] text-[var(--nb-ink)] text-xs font-semibold whitespace-nowrap transition-colors"
              >
                <Upload className="h-4 w-4 text-[var(--nb-accent-text)]" />
                <span>{t.importLocal}</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--nb-border)] rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] overflow-hidden">
            {downloads.length > 0 ? (
              downloads.map((rec, idx) => (
                <TrackRow
                  key={rec.id}
                  track={rec.track}
                  index={idx}
                  lang={lang}
                  isCurrent={currentTrackId === rec.track.id}
                  isPlaying={isPlaying}
                  isFavorite={favorites.has(rec.track.id)}
                  isDownloaded={true}
                  downloadedSizeBytes={rec.sizeBytes}
                  onPlayToggle={(tr) => onPlayToggle(tr, savedTracksList)}
                  onRequestDownload={onRequestDownload}
                  onToggleFavorite={onToggleFavorite}
                  onAddToPlaylist={onAddToPlaylist}
                  onExportDisk={onExportDisk}
                  onDeleteDownload={onDeleteDownload}
                />
              ))
            ) : (
              <div className="py-12 px-6 text-center">
                <Download className="mx-auto h-8 w-8 text-[var(--nb-ink-subtle)]" />
                <p className="mt-3 text-sm text-[var(--nb-ink-muted)]">
                  {lang === 'ar'
                    ? 'أي مقطع تقوم بتحميله أو استيراده سيظهر هنا تلقائياً للتشغيل بدون إنترنت.'
                    : 'Any track you download or import will automatically appear here for offline playback.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab: Playlists (includes automatic Saved Downloads smart playlist) */}
      {subTab === 'playlists' && (
        <div className="space-y-5">
          <form onSubmit={handleCreatePlaylist} className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1">
              <label htmlFor="new-playlist-input" className="sr-only">
                {t.playlistNamePlaceholder}
              </label>
              <input
                id="new-playlist-input"
                type="text"
                value={newPlaylistName}
                onChange={(e) => {
                  setNewPlaylistName(e.target.value);
                  if (playlistError) setPlaylistError(null);
                }}
                placeholder={t.playlistNamePlaceholder}
                className="h-11 w-full rounded-xl border border-[var(--nb-border-strong)] bg-[var(--nb-surface)] px-4 text-sm text-[var(--nb-ink)] placeholder:text-[var(--nb-ink-subtle)] focus:border-[var(--nb-accent)] focus:outline-none"
              />
              {playlistError && (
                <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{playlistError}</p>
              )}
            </div>
            <button
              type="submit"
              className="h-11 px-5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{t.addPlaylistBtn}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Automatic Smart Playlist: All Offline Downloads */}
            <div
              className={`flex items-center justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                isAutoDownloadsSelected
                  ? 'border-[var(--nb-accent)] bg-[var(--nb-accent-soft)]'
                  : 'border-[var(--nb-border)] bg-[var(--nb-surface)] hover:border-[var(--nb-border-strong)]'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedPlaylistId(AUTO_DOWNLOADS_PLAYLIST_ID)}
                className="flex items-center gap-3 min-w-0 flex-1 text-start"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--nb-accent-soft)] text-[var(--nb-accent-text)]">
                  <Download className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-semibold text-[var(--nb-ink)]">
                    {lang === 'ar' ? 'التحميلات المحفوظة' : 'Saved Downloads'}
                  </p>
                  <p className="text-xs text-[var(--nb-ink-muted)] font-mono tabular-nums">
                    {downloads.length}{' '}
                    <span className="font-sans">
                      {lang === 'ar' ? 'مقطع · تلقائية' : 'tracks · auto'}
                    </span>
                  </p>
                </div>
              </button>
            </div>

            {playlists.map((pl) => {
              const selected = !isAutoDownloadsSelected && activeCustomPlaylist?.id === pl.id;
              return (
                <div
                  key={pl.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                    selected
                      ? 'border-[var(--nb-accent)] bg-[var(--nb-accent-soft)]'
                      : 'border-[var(--nb-border)] bg-[var(--nb-surface)] hover:border-[var(--nb-border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPlaylistId(pl.id)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-start"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--nb-accent-soft)] text-[var(--nb-accent-text)]">
                      <ListMusic className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold text-[var(--nb-ink)]">
                        {pl.name}
                      </p>
                      <p className="text-xs text-[var(--nb-ink-muted)] font-mono tabular-nums">
                        {pl.trackIds.length}{' '}
                        <span className="font-sans">{lang === 'ar' ? 'مقطع' : 'tracks'}</span>
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePlaylist(pl.id)}
                    aria-label={`${lang === 'ar' ? 'حذف قائمة' : 'Delete playlist'} ${pl.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--nb-ink-subtle)] hover:text-red-500 hover:bg-red-500/10 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {(isAutoDownloadsSelected || activeCustomPlaylist) && (
            <div className="divide-y divide-[var(--nb-border)] rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[var(--nb-surface-muted)]/40">
                <div className="min-w-0">
                  <span className="font-display text-sm font-semibold text-[var(--nb-ink)] truncate block">
                    {activePlaylistTitle}
                  </span>
                  <span className="text-xs text-[var(--nb-ink-muted)] font-mono tabular-nums">
                    {activePlaylistTracks.length}{' '}
                    <span className="font-sans">{lang === 'ar' ? 'مقطع' : 'tracks'}</span>
                  </span>
                </div>
                {activePlaylistTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onPlayToggle(activePlaylistTracks[0], activePlaylistTracks)}
                    className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{lang === 'ar' ? 'تشغيل القائمة' : 'Play Playlist'}</span>
                  </button>
                )}
              </div>
              {activePlaylistTracks.length > 0 ? (
                activePlaylistTracks.map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    index={idx}
                    lang={lang}
                    isCurrent={currentTrackId === track.id}
                    isPlaying={isPlaying}
                    isFavorite={favorites.has(track.id)}
                    isDownloaded={downloadedIds.has(track.id)}
                    downloadJob={activeJobs[track.id]}
                    onPlayToggle={(tr) => onPlayToggle(tr, activePlaylistTracks)}
                    onRequestDownload={onRequestDownload}
                    onToggleFavorite={onToggleFavorite}
                    onAddToPlaylist={onAddToPlaylist}
                  />
                ))
              ) : (
                <p className="py-10 px-4 text-center text-xs text-[var(--nb-ink-muted)]">
                  {isAutoDownloadsSelected
                    ? lang === 'ar'
                      ? 'لا توجد تحميلات بعد — اضغط على أيقونة التحميل بجانب أي مقطع لحفظه هنا.'
                      : 'No downloads yet — tap the download icon on any track to save it here.'
                    : lang === 'ar'
                    ? 'القائمة فارغة — اضغط على زر الإضافة لقائمة تشغيل بجانب أي مقطع.'
                    : 'This playlist is empty — tap Add to Playlist on any track.'}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab: Favorites */}
      {subTab === 'favorites' && (
        <div className="divide-y divide-[var(--nb-border)] rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] overflow-hidden">
          {favoriteTracks.length > 0 ? (
            favoriteTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                lang={lang}
                isCurrent={currentTrackId === track.id}
                isPlaying={isPlaying}
                isFavorite={favorites.has(track.id)}
                isDownloaded={downloadedIds.has(track.id)}
                downloadJob={activeJobs[track.id]}
                onPlayToggle={(tr) => onPlayToggle(tr, favoriteTracks)}
                onRequestDownload={onRequestDownload}
                onToggleFavorite={onToggleFavorite}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))
          ) : (
            <div className="py-14 text-center">
              <Heart className="mx-auto h-8 w-8 text-[var(--nb-ink-subtle)]" />
              <p className="mt-3 text-sm text-[var(--nb-ink-muted)]">{t.noFavorites}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
