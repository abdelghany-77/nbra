import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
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
 * 1. DISCOVER VIEW (Home / Curated Vocal Studio)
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
    <div className="space-y-8">
      {/* Primary Editorial Focal Anchor */}
      <section className="relative overflow-hidden rounded-3xl bg-slate-900 text-white min-h-[260px] sm:min-h-[300px] flex items-end">
        {!heroImgFailed ? (
          <img
            src={HERO_STUDIO_IMAGE}
            alt={t.heroTitle}
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-950" />
        )}
        {/* Measured dual-axis scrim ensuring crisp >7:1 readability over studio walnut slats */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/25" />
        <div
          className={`absolute inset-0 ${
            lang === 'ar'
              ? 'bg-gradient-to-l from-black/80 via-black/45 to-transparent'
              : 'bg-gradient-to-r from-black/80 via-black/45 to-transparent'
          }`}
        />

        <div className="relative z-10 w-full p-6 sm:p-8 max-w-2xl">
          <p className="text-xs font-medium text-emerald-300 tracking-wide">
            {lang === 'ar'
              ? 'صوت بشري نقي · بدون موسيقى · يعمل محلياً بدون إنترنت'
              : 'Pure Human Voice · Zero Instruments · Offline Local Storage'}
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold leading-tight text-white">
            {t.heroTitle}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-200 max-w-xl">
            {t.heroSubtitle}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onPlayAll}
              className="h-11 px-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{t.heroPlayBtn}</span>
            </button>
            <button
              type="button"
              onClick={onGoSearch}
              className="h-11 px-5 inline-flex items-center gap-2 rounded-xl bg-white/14 hover:bg-white/22 text-white text-sm font-medium backdrop-blur-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="h-4 w-4" />
              <span>{t.heroSearchBtn}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Curated Vocal Collections */}
      <section aria-labelledby="collections-heading">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 id="collections-heading" className="text-lg font-bold text-slate-900 dark:text-white">
            {t.curatedCollections}
          </h2>
          {categoryFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onChangeCategory('all')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              {lang === 'ar' ? 'عرض جميع التصنيفات' : 'Show all collections'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {CURATED_COLLECTIONS.map((col) => {
            const active = categoryFilter === col.category;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => onChangeCategory(active ? 'all' : col.category)}
                className={`group text-start rounded-2xl border p-2.5 transition-colors ${
                  active
                    ? 'border-emerald-600 bg-emerald-500/8 dark:border-emerald-500 dark:bg-emerald-500/12'
                    : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="aspect-square w-full overflow-hidden rounded-xl bg-slate-200 dark:bg-[#1C202A]">
                  <img
                    src={col.coverUrl}
                    alt={lang === 'ar' ? col.titleAr : col.titleEn}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <p className="mt-2.5 truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'ar' ? col.titleAr : col.titleEn}
                </p>
                <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? col.subtitleAr : col.subtitleEn}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Verified Music-Free Tracks + Purity Segmented Filter */}
      <section aria-labelledby="trending-heading">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 id="trending-heading" className="text-lg font-bold text-slate-900 dark:text-white">
              {t.trendingVocals}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tracks.length} {lang === 'ar' ? 'مقطع موثّق بدون موسيقى' : 'verified music-free tracks'}
            </p>
          </div>

          <div
            className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] p-1 w-full sm:w-auto"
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
                    ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-2">
          {tracks.length > 0 ? (
            tracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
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
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.searchEmpty}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

/* ============================================================================
 * 2. ADVANCED STRICT VOCAL-ONLY SEARCH & MULTI-DIMENSIONAL FILTER VIEW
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
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);
  const [newBlockedTerm, setNewBlockedTerm] = useState('');
  const [blockedInputError, setBlockedInputError] = useState<string | null>(null);
  const [autoSuggestions, setAutoSuggestions] = useState<string[]>([]);
  const [showAutoSuggestions, setShowAutoSuggestions] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Debounced smart search-as-you-type suggestions (with typo tolerance via /api/suggest)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setAutoSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions?: string[] };
        setAutoSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
      } catch {
        // Ignore aborted or transient suggest requests
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Close autocomplete dropdown on outside click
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
  const hasActiveAdvancedFilters =
    languageFilter !== 'all' ||
    durationFilter !== 'all' ||
    sourceFilter !== 'all' ||
    sortBy !== 'relevance' ||
    purityFilter !== 'all';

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
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.navSearch}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {lang === 'ar'
              ? 'ابحث عن أي أغنية أو نشيد مع تصحيح إملائي تلقائي — يتم جلب النسخ بدون موسيقى والأكابيلا فقط.'
              : 'Search any song or artist with smart spellcheck — returns music-free and vocal-only versions strictly.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdvancedFilters((v) => !v)}
          aria-expanded={showAdvancedFilters}
          className={`h-10 px-4 inline-flex items-center gap-2 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors self-start sm:self-auto ${
            showAdvancedFilters
              ? 'border-emerald-600/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-white/12 bg-white dark:bg-[#14171E] text-slate-700 dark:text-slate-300'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{lang === 'ar' ? 'فلاتر الصوت الصافي' : 'Vocal Filters'}</span>
        </button>
      </div>

      {/* Primary Search Form + Smart Autocomplete */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div ref={searchBoxRef} className="relative flex-1">
          <label htmlFor="vocal-search-input" className="sr-only">
            {t.searchPlaceholder}
          </label>
          <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-4 h-4.5 w-4.5 text-slate-400" />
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
            className="h-12 w-full rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#14171E] ps-11 pe-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
          />

          {showAutoSuggestions && autoSuggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label={lang === 'ar' ? 'اقتراحات البحث الذكي' : 'Smart search suggestions'}
              className="absolute start-0 end-0 top-full mt-1.5 z-30 rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#14171E] shadow-xl overflow-hidden divide-y divide-slate-100 dark:divide-white/[0.06]"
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
                    className="flex w-full items-center gap-3 min-h-[44px] px-4 py-2.5 text-start text-sm text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors"
                  >
                    <Search className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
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
          className="h-12 px-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          <span>{t.searchAction}</span>
        </button>
      </form>

      {/* Quick Search Suggestions */}
      <div className="flex flex-wrap items-center gap-2">
        {suggestions.map((term) => (
          <button
            key={term}
            type="button"
            onClick={() => {
              onQueryChange(term);
              onSubmitSearch(term, purityFilter);
            }}
            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#14171E] text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-emerald-600/50 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
          >
            {term}
          </button>
        ))}
      </div>

      {/* Multi-Dimensional Vocal-Only Filter & Custom Exclusion Guard Panel */}
      {showAdvancedFilters && (
        <section
          aria-label={lang === 'ar' ? 'إعدادات التصفية الصوتية الصارمة' : 'Strict vocal filtering controls'}
          className="rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-4 sm:p-5 space-y-4"
        >
          {/* Row 1: Purity Segmented Bar + Reset */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-white/[0.05] p-1 w-full sm:w-auto"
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
                  className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap text-center transition-colors ${
                    purityFilter === opt.id
                      ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {hasActiveAdvancedFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap self-start sm:self-auto"
              >
                {lang === 'ar' ? 'إعادة ضبط الفلاتر' : 'Reset filters'}
              </button>
            )}
          </div>

          {/* Row 2: Language, Duration, Source, and Sort Selectors */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="filter-lang-select"
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
              >
                {lang === 'ar' ? 'اللغة' : 'Language'}
              </label>
              <select
                id="filter-lang-select"
                value={languageFilter}
                onChange={(e) => onLanguageFilterChange(e.target.value as 'all' | 'ar' | 'en')}
                className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1218] px-3 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
              >
                <option value="all">{lang === 'ar' ? 'جميع اللغات' : 'All languages'}</option>
                <option value="ar">{lang === 'ar' ? 'العربية فقط' : 'Arabic only'}</option>
                <option value="en">{lang === 'ar' ? 'الإنجليزية فقط' : 'English only'}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-duration-select"
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
              >
                {lang === 'ar' ? 'مدة المقطع' : 'Duration'}
              </label>
              <select
                id="filter-duration-select"
                value={durationFilter}
                onChange={(e) => onDurationFilterChange(e.target.value as DurationBucket)}
                className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1218] px-3 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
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
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
              >
                {lang === 'ar' ? 'مصدر الصوت' : 'Audio Source'}
              </label>
              <select
                id="filter-source-select"
                value={sourceFilter}
                onChange={(e) => onSourceFilterChange(e.target.value as SearchSourceFilter)}
                className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1218] px-3 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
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
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
              >
                {lang === 'ar' ? 'الترتيب حسب' : 'Sort By'}
              </label>
              <select
                id="filter-sort-select"
                value={sortBy}
                onChange={(e) => onSortByChange(e.target.value as SearchSortOption)}
                className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1218] px-3 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
              >
                <option value="relevance">{lang === 'ar' ? 'الأكثر تطابقاً' : 'Best match'}</option>
                <option value="offline-first">{lang === 'ar' ? 'المحملة محلياً أولاً' : 'Offline saved first'}</option>
                <option value="bitrate-desc">{lang === 'ar' ? 'أعلى جودة صوت' : 'Highest bitrate'}</option>
                <option value="duration-asc">{lang === 'ar' ? 'الأقصر أولاً' : 'Shortest first'}</option>
                <option value="duration-desc">{lang === 'ar' ? 'الأطول أولاً' : 'Longest first'}</option>
              </select>
            </div>
          </div>

          {/* Row 3: Custom Excluded Musical Keywords Guard */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.07]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">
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
                        className="inline-flex items-center gap-1 text-xs font-mono text-emerald-700 dark:text-emerald-400 hover:text-red-500 transition-colors"
                      >
                        <span>{term}</span>
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                  </span>
                ) : (
                  <span className="text-slate-400">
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
                  className="h-9 w-44 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0F1218] px-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/12 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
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
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <p className="truncate">
              {lang === 'ar'
                ? 'تم تصحيح البحث إملائياً تلقائياً إلى:'
                : 'Automatically corrected spelling to:'}{' '}
              <span className="font-bold text-emerald-800 dark:text-emerald-300">
                {correctedQuery}
              </span>
            </p>
          </div>
        </div>
      )}

      {/* Strict No-Music Guard Notice when musical terms were blocked */}
      {blockedTermsRemoved.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
          <div>
            <p className="font-semibold">{t.searchGuardTitle}</p>
            <p className="mt-0.5 text-xs opacity-90">
              {t.searchGuardBody}{' '}
              <span className="font-mono font-semibold">{blockedTermsRemoved.join(' · ')}</span>
            </p>
          </div>
        </div>
      )}

      {/* Result Summary Bar + Batch Offline Download CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span>{t.searchLiveNote}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
            {visibleResults.length} {lang === 'ar' ? 'نتيجة صافية' : 'pure vocal matches'}
          </span>
          {liveSourceCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                +{liveSourceCount}{' '}
                {lang === 'ar' ? 'من البحث الشامل المباشر' : 'live universal results'}
              </span>
            </>
          )}
          {filteredOutCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {lang === 'ar'
                  ? `تم استبعاد ${filteredOutCount} نتائج غير صوتية`
                  : `${filteredOutCount} musical results excluded`}
              </span>
            </>
          )}
        </div>

        {downloadableCount > 0 && (
          <button
            type="button"
            onClick={() => onBatchDownload(visibleResults.filter((tr) => !downloadedIds.has(tr.id)))}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/12 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-400 text-xs font-semibold transition-colors whitespace-nowrap"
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
        <div className="rounded-2xl border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Results List */}
      <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-2">
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex items-center gap-3 animate-pulse">
                <div className="h-12 w-12 rounded-xl bg-slate-200 dark:bg-white/10" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/5 rounded bg-slate-200 dark:bg-white/10" />
                  <div className="h-3 w-3/5 rounded bg-slate-100 dark:bg-white/5" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleResults.length > 0 ? (
          visibleResults.map((track) => (
            <TrackRow
              key={track.id}
              track={track}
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
            <Mic2 className="mx-auto h-9 w-9 text-slate-400" />
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{t.searchEmpty}</p>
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
            className="h-12 w-full sm:w-auto sm:min-w-[280px] px-6 inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-600/35 bg-emerald-500/8 hover:bg-emerald-500/15 disabled:opacity-60 text-emerald-800 dark:text-emerald-300 text-sm font-semibold transition-colors whitespace-nowrap"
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
 * 3. DOWNLOADS VIEW (Capacitor Filesystem Local Storage Manager)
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
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.downloadsTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.downloadsSubtitle}</p>
        </div>
        {downloadedTracksList.length > 0 && (
          <button
            type="button"
            onClick={() => onPlayToggle(downloadedTracksList[0], downloadedTracksList)}
            className="h-11 px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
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

      {/* Capacitor Filesystem & Local Storage Overview Card */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
              {storageInfo?.isNative ? (
                <Smartphone className="h-5 w-5" />
              ) : (
                <HardDrive className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {storageInfo?.isNative
                  ? lang === 'ar'
                    ? 'تخزين جهاز Android عبر Capacitor Filesystem'
                    : 'Android Device Storage via Capacitor Filesystem'
                  : lang === 'ar'
                  ? 'خزنة التخزين المحلي (IndexedDB + Capacitor Ready)'
                  : 'Local Offline Vault (IndexedDB + Capacitor Ready)'}
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-slate-500 dark:text-slate-400" dir="ltr">
                {storageInfo?.directoryPath ?? 'Documents/Nabra/'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-end">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.storageUsed}</p>
              <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {formatFileSize(totalBytes)} · {downloads.length}{' '}
                {lang === 'ar' ? 'ملف' : 'files'}
              </p>
            </div>

            {storageInfo?.isNative && storageInfo.permissionState !== 'granted' && (
              <button
                type="button"
                onClick={onRequestNativePermission}
                className="h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
              >
                {lang === 'ar' ? 'تفعيل إذن التخزين' : 'Grant Storage Access'}
              </button>
            )}
          </div>
        </div>

        {/* Storage Usage Bar */}
        <div className="space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${usagePercent}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'ar'
                  ? 'تصنيف تلقائي للمجلدات: PureVocal / Acapella / Poetry'
                  : 'Auto-organized folders: PureVocal / Acapella / Poetry'}
              </span>
            </span>

            {downloads.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="text-slate-500 hover:text-red-500 transition-colors"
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
                  className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-slate-200"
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
        <section className="rounded-3xl border border-emerald-600/25 bg-emerald-500/8 p-4 space-y-3">
          <h2 className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            {t.activeQueue} ({runningJobs.length})
          </h2>
          {runningJobs.map((job) => (
            <div key={job.trackId} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-800 dark:text-slate-200">
                <span className="truncate font-medium">{job.title}</span>
                <span className="font-mono tabular-nums">{job.progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-150"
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
            <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3.5 h-4 w-4 text-slate-400" />
            <input
              id="offline-search-input"
              type="search"
              value={offlineQuery}
              onChange={(e) => setOfflineQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث داخل ملفاتك المحملة...' : 'Filter local files...'}
              className="h-10 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#14171E] ps-10 pe-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] p-1 w-full sm:w-auto">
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
                    ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Downloaded Tracks List */}
      <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-2">
        {filteredDownloads.length > 0 ? (
          filteredDownloads.map((rec) => (
            <div key={rec.id}>
              <TrackRow
                track={rec.track}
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
              {rec.nativeRelativePath && (
                <p
                  className="px-3 pb-2 text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate"
                  dir="ltr"
                >
                  Documents/{rec.nativeRelativePath}
                </p>
              )}
            </div>
          ))
        ) : (
          <div className="py-16 px-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-white/[0.06] text-slate-400">
              <Download className="h-6 w-6" />
            </div>
            <p className="mt-3 max-w-sm mx-auto text-sm text-slate-600 dark:text-slate-400">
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
                className="mt-5 h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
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
 * 4. LIBRARY VIEW (Favorites, Playlists, Local Imported Files, Settings/APK)
 * ==========================================================================*/
interface LibraryViewProps extends SharedTrackHandlers {
  allTracksMap: Map<string, VocalTrack>;
  localImports: DownloadedTrackRecord[];
  playlists: UserPlaylist[];
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onTriggerLocalImport: () => void;
  onOpenSettings: () => void;
  onDeleteDownload: (trackId: string) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  allTracksMap,
  localImports,
  playlists,
  onCreatePlaylist,
  onDeletePlaylist,
  onTriggerLocalImport,
  onOpenSettings,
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
  const [subTab, setSubTab] = useState<'favorites' | 'playlists' | 'local'>('favorites');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);

  const favoriteTracks = Array.from(favorites)
    .map((id) => allTracksMap.get(id))
    .filter((tr): tr is VocalTrack => Boolean(tr));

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

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0] ?? null;
  const activePlaylistTracks = activePlaylist
    ? activePlaylist.trackIds
        .map((id) => allTracksMap.get(id))
        .filter((tr): tr is VocalTrack => Boolean(tr))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.libraryTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {lang === 'ar'
              ? 'إدارة قوائم التشغيل، المفضلة، وملفاتك الصوتية المستوردة من الجهاز.'
              : 'Manage favorites, custom playlists, and audio files imported from your device.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="h-11 px-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#14171E] text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Settings className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span>{lang === 'ar' ? 'الإعدادات و APK' : 'Settings & APK'}</span>
        </button>
      </div>

      {/* Segmented Library Switcher */}
      <div
        className="inline-grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] p-1 w-full sm:w-auto"
        role="tablist"
      >
        {(
          [
            { id: 'favorites', label: `${t.favoritesTab} (${favoriteTracks.length})` },
            { id: 'playlists', label: `${t.playlistsTab} (${playlists.length})` },
            { id: 'local', label: `${t.localFilesTab} (${localImports.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`h-10 px-4 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              subTab === tab.id
                ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sub-tab: Favorites */}
      {subTab === 'favorites' && (
        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-2">
          {favoriteTracks.length > 0 ? (
            favoriteTracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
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
              <Heart className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t.noFavorites}</p>
            </div>
          )}
        </div>
      )}

      {/* Sub-tab: Playlists */}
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
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#14171E] px-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
              {playlistError && (
                <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{playlistError}</p>
              )}
            </div>
            <button
              type="submit"
              className="h-11 px-5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{t.addPlaylistBtn}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {playlists.map((pl) => {
              const selected = activePlaylist?.id === pl.id;
              return (
                <div
                  key={pl.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                    selected
                      ? 'border-emerald-600 bg-emerald-500/8 dark:border-emerald-500 dark:bg-emerald-500/12'
                      : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPlaylistId(pl.id)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-start"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                      <ListMusic className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {pl.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {pl.trackIds.length} {lang === 'ar' ? 'مقطع' : 'tracks'}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePlaylist(pl.id)}
                    aria-label={`${lang === 'ar' ? 'حذف قائمة' : 'Delete playlist'} ${pl.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {activePlaylist && (
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-2">
              <div className="px-3 py-2.5 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {activePlaylist.name}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {activePlaylistTracks.length} {lang === 'ar' ? 'مقطع' : 'tracks'}
                </span>
              </div>
              {activePlaylistTracks.length > 0 ? (
                activePlaylistTracks.map((track) => (
                  <TrackRow
                    key={track.id}
                    track={track}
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
                <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'القائمة فارغة — اضغط على زر الإضافة لقائمة تشغيل بجانب أي مقطع.'
                    : 'This playlist is empty — tap Add to Playlist on any track.'}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab: Local Device Audio Imports */}
      {subTab === 'local' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-4">
            <div className="flex items-center gap-3">
              <FolderOpen className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <p className="text-sm text-slate-700 dark:text-slate-300">{t.noLocalFiles}</p>
            </div>
            <button
              type="button"
              onClick={onTriggerLocalImport}
              className="h-10 px-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span>{t.importLocal}</span>
            </button>
          </div>

          {localImports.length > 0 && (
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#14171E] p-2">
              {localImports.map((rec) => (
                <TrackRow
                  key={rec.id}
                  track={rec.track}
                  lang={lang}
                  isCurrent={currentTrackId === rec.track.id}
                  isPlaying={isPlaying}
                  isFavorite={favorites.has(rec.track.id)}
                  isDownloaded={true}
                  downloadedSizeBytes={rec.sizeBytes}
                  onPlayToggle={(tr) =>
                    onPlayToggle(
                      tr,
                      localImports.map((l) => l.track)
                    )
                  }
                  onRequestDownload={onRequestDownload}
                  onToggleFavorite={onToggleFavorite}
                  onDeleteDownload={onDeleteDownload}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
