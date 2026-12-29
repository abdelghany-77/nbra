import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Download,
  Library,
  Pause,
  Play,
  Search,
  Settings,
  Sliders,
  Upload,
  X,
} from 'lucide-react';
import type {
  ActiveDownloadJob,
  AppLanguage,
  DownloadedTrackRecord,
  DownloadFormat,
  DurationBucket,
  EqualizerBand,
  EqualizerPresetId,
  NavTab,
  RepeatMode,
  SearchResponsePayload,
  SearchSortOption,
  SearchSourceFilter,
  StorageEnvironmentInfo,
  TrackCategory,
  UserPlaylist,
  VocalPurityLevel,
  VocalTrack,
} from './types/audio';
import { COVER_ACAPELLA, VERIFIED_VOCAL_CATALOG } from './data/catalog';
import { createInitialBands, VocalAudioEngine } from './services/audioEngine';
import { YouTubeAudioBridge } from './services/youtubeAudioBridge';
import { generatePureVocalWavBlob } from './services/vocalAudioSynth';
import {
  clearAllOfflineTracks,
  deleteOfflineTrack,
  exportBlobToDeviceDisk,
  getOfflineAudioBlob,
  getStorageEnvironmentInfo,
  isCapacitorNative,
  listOfflineTracks,
  loadCustomBlockedTerms,
  loadFavorites,
  loadPlaylists,
  requestNativeStoragePermission,
  saveCustomBlockedTerms,
  saveFavorites,
  saveOfflineTrack,
  savePlaylists,
} from './services/localStorageDb';
import { downloadYouTubeAudioOnNativePhone } from './services/nativeCapacitorDownloader';
import { buildStrictVocalQuery, filterVocalTracks } from './utils/vocalFilter';
import { COPY } from './utils/i18n';
import { BrandLogo } from './components/BrandLogo';
import { DownloadSheet } from './components/DownloadSheet';
import { StudioPlayerPanel } from './components/StudioPlayerPanel';
import { SettingsApkModal } from './components/SettingsApkModal';
import { DiscoverView, DownloadsView, LibraryView, SearchView } from './components/Views';

export default function App() {
  // Appearance & Language State
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('sada_safi_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('sada_safi_lang');
      return saved === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });

  const [activeTab, setActiveTab] = useState<NavTab>('discover');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobilePlayerOpen, setMobilePlayerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Discover Filter State
  const [discoverPurity, setDiscoverPurity] = useState<VocalPurityLevel | 'all'>('all');
  const [discoverCategory, setDiscoverCategory] = useState<TrackCategory | 'all'>('all');

  // Strict Vocal Search & Advanced Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchPurity, setSearchPurity] = useState<VocalPurityLevel | 'all'>('all');
  const [searchLangFilter, setSearchLangFilter] = useState<'all' | 'ar' | 'en'>('all');
  const [searchDurationFilter, setSearchDurationFilter] = useState<DurationBucket>('all');
  const [searchSourceFilter, setSearchSourceFilter] = useState<SearchSourceFilter>('all');
  const [searchSortBy, setSearchSortBy] = useState<SearchSortOption>('relevance');
  const [customBlockedTerms, setCustomBlockedTerms] = useState<string[]>(() =>
    loadCustomBlockedTerms()
  );

  const [searchResults, setSearchResults] = useState<VocalTrack[]>(VERIFIED_VOCAL_CATALOG);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [blockedTermsRemoved, setBlockedTermsRemoved] = useState<string[]>([]);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const [liveSourceCount, setLiveSourceCount] = useState(0);
  const [filteredOutCount, setFilteredOutCount] = useState(0);
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);

  // Offline Downloads, Capacitor Filesystem & Library State
  const [downloads, setDownloads] = useState<DownloadedTrackRecord[]>([]);
  const [storageInfo, setStorageInfo] = useState<StorageEnvironmentInfo | null>(null);
  const [activeJobs, setActiveJobs] = useState<Record<string, ActiveDownloadJob>>({});
  const [downloadModalTrack, setDownloadModalTrack] = useState<VocalTrack | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(loadFavorites()));
  const [playlists, setPlaylists] = useState<UserPlaylist[]>(() => loadPlaylists());
  const [playlistPickerTrack, setPlaylistPickerTrack] = useState<VocalTrack | null>(null);

  // Player & Equalizer State (Dual-Engine: HTML5 Web Audio + Hidden YouTube Audio Bridge)
  const engineRef = useRef<VocalAudioEngine | null>(null);
  const ytBridgeRef = useRef<YouTubeAudioBridge | null>(null);
  const activeEngineRef = useRef<'html5' | 'youtube'>('html5');
  const handleTrackEndedRef = useRef<() => void>(() => {});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [queue, setQueue] = useState<VocalTrack[]>(VERIFIED_VOCAL_CATALOG);
  const [currentTrack, setCurrentTrack] = useState<VocalTrack | null>(VERIFIED_VOCAL_CATALOG[0]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
  const [isOfflinePlayback, setIsOfflinePlayback] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(VERIFIED_VOCAL_CATALOG[0].durationSec);
  const [volume, setVolume] = useState(0.85);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [shuffle, setShuffle] = useState(false);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);
  const [eqPreset, setEqPreset] = useState<EqualizerPresetId>('vocal-clarity');
  const [eqBands, setEqBands] = useState<EqualizerBand[]>(() => createInitialBands('vocal-clarity'));
  const [visualizerBars, setVisualizerBars] = useState<number[]>(() =>
    new Array<number>(18).fill(0.18)
  );

  const t = COPY[lang];

  // Sync HTML theme class atomically & RTL/LTR direction
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('sada_safi_theme', theme);
    } catch {
      // ignore
    }
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      root.classList.remove('theme-switching');
    };
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('sada_safi_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // Load persisted IndexedDB offline downloads on mount
  useEffect(() => {
    let active = true;
    listOfflineTracks().then((records) => {
      if (active) setDownloads(records);
    });
    return () => {
      active = false;
    };
  }, []);

  // Refresh Capacitor / Web local storage environment info whenever downloads change
  useEffect(() => {
    let active = true;
    getStorageEnvironmentInfo(downloads).then((info) => {
      if (active) setStorageInfo(info);
    });
    return () => {
      active = false;
    };
  }, [downloads]);

  // Initialize VocalAudioEngine & YouTubeAudioBridge once
  useEffect(() => {
    const engine = new VocalAudioEngine();
    engine.setVolume(0.85);
    engineRef.current = engine;

    const el = engine.getElement();
    const onTime = () => {
      if (activeEngineRef.current === 'html5') {
        setCurrentTime(el.currentTime || 0);
      }
    };
    const onMeta = () => {
      if (activeEngineRef.current === 'html5' && Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
    };
    const onPlay = () => {
      if (activeEngineRef.current === 'html5') setIsPlaying(true);
    };
    const onPause = () => {
      if (activeEngineRef.current === 'html5') setIsPlaying(false);
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);

    const ytBridge = new YouTubeAudioBridge({
      onPlay: () => {
        if (activeEngineRef.current === 'youtube') setIsPlaying(true);
      },
      onPause: () => {
        if (activeEngineRef.current === 'youtube') setIsPlaying(false);
      },
      onEnded: () => {
        if (activeEngineRef.current === 'youtube') {
          handleTrackEndedRef.current();
        }
      },
      onTimeUpdate: (cur, dur) => {
        if (activeEngineRef.current === 'youtube') {
          setCurrentTime(cur);
          if (dur > 0) setDuration(dur);
        }
      },
      onError: () => {
        if (activeEngineRef.current === 'youtube') {
          setIsPlaying(false);
        }
      },
    });
    ytBridgeRef.current = ytBridge;

    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      engine.dispose();
      ytBridge.dispose();
      ytBridgeRef.current = null;
    };
  }, []);

  // Visualizer animation frame (only runs while actively playing)
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let tick = 0;
    const step = () => {
      tick += 1;
      if (tick % 4 === 0) {
        if (activeEngineRef.current === 'youtube') {
          const tNow = performance.now() / 220;
          const organic = Array.from({ length: 18 }, (_, i) => {
            const centerBoost = 1 - Math.abs(i - 8.5) / 10;
            const wave =
              0.42 +
              0.32 * Math.sin(tNow + i * 0.55) +
              0.18 * Math.cos(tNow * 1.7 - i * 0.35);
            return Math.max(0.14, Math.min(0.95, wave * (0.65 + centerBoost * 0.45)));
          });
          setVisualizerBars(organic);
        } else if (engineRef.current) {
          const bars = engineRef.current.getFrequencyBars(18);
          setVisualizerBars(bars);
        }
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepMinutesLeft === null) return;
    const timer = setInterval(() => {
      setSleepMinutesLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          engineRef.current?.pause();
          ytBridgeRef.current?.pause();
          showToast(lang === 'ar' ? 'انتهى مؤقت النوم وتوقف التشغيل' : 'Sleep timer ended');
          return null;
        }
        return prev - 1;
      });
    }, 60_000);
    return () => clearInterval(timer);
  }, [sleepMinutesLeft, lang, showToast]);

  // Resolve and play a track (Offline IndexedDB/Capacitor -> SoundCloud Direct Audio -> YouTube Bridge -> Archive -> Pure Vocal Synth)
  const loadAndPlayTrack = useCallback(
    async (track: VocalTrack, customQueue?: VocalTrack[], directOfflineBlob?: Blob) => {
      if (customQueue && customQueue.length > 0) {
        setQueue(customQueue);
      }
      setCurrentTrack(track);
      setHasStartedPlayback(true);
      setCurrentTime(0);
      setDuration(track.durationSec);

      const engine = engineRef.current;
      if (!engine) return;

      const downloadedRec = downloads.find((d) => d.id === track.id);

      const syncMediaSession = () => {
        if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.artist,
            album: track.album,
          });
        }
      };

      try {
        // 1. Prefer locally saved offline Blob from IndexedDB / Capacitor Filesystem
        const offlineBlob =
          directOfflineBlob ?? (await getOfflineAudioBlob(track.id, downloadedRec));
        if (offlineBlob) {
          ytBridgeRef.current?.stop();
          activeEngineRef.current = 'html5';
          const objUrl = URL.createObjectURL(offlineBlob);
          await engine.loadSource(objUrl, true);
          setIsOfflinePlayback(true);
          engine.setPlaybackRate(playbackRate);
          engine.applyEqualizerBands(eqBands);
          await engine.play();
          syncMediaSession();
          return;
        }

        // 2. Direct real SoundCloud vocal-only audio stream (supports 5-band Vocal EQ & FFT Visualizer)
        if (track.soundcloudTrackId) {
          ytBridgeRef.current?.stop();
          activeEngineRef.current = 'html5';
          const scUrl = `/api/sc-audio/${encodeURIComponent(track.soundcloudTrackId)}`;
          await engine.loadSource(scUrl, false);
          setIsOfflinePlayback(false);
          engine.setPlaybackRate(playbackRate);
          engine.applyEqualizerBands(eqBands);
          await engine.play();
          syncMediaSession();
          return;
        }

        // 3. Direct YouTube vocal-only playback via hidden YouTube Audio Bridge
        if (track.youtubeVideoId && ytBridgeRef.current) {
          engine.pause();
          activeEngineRef.current = 'youtube';
          setIsOfflinePlayback(false);
          await ytBridgeRef.current.playVideo(track.youtubeVideoId, volume, playbackRate);
          syncMediaSession();
          return;
        }

        // 4. Live SSRF-protected Archive.org stream
        if (track.remoteUrl) {
          ytBridgeRef.current?.stop();
          activeEngineRef.current = 'html5';
          const proxyUrl = `/api/stream?url=${encodeURIComponent(track.remoteUrl)}`;
          await engine.loadSource(proxyUrl, false);
          setIsOfflinePlayback(false);
          engine.setPlaybackRate(playbackRate);
          engine.applyEqualizerBands(eqBands);
          await engine.play();
          syncMediaSession();
          return;
        }

        // 5. Instant pure human vocal-formant WAV audio for studio showcase tracks
        ytBridgeRef.current?.stop();
        activeEngineRef.current = 'html5';
        const blob = generatePureVocalWavBlob(
          track.synthProfile ?? {
            notes: [220, 246.94, 261.63, 293.66, 261.63, 220],
            bpm: 64,
            vowel: 'ah',
            layers: 1,
          },
          24
        );
        const objUrl = URL.createObjectURL(blob);
        await engine.loadSource(objUrl, true);
        setIsOfflinePlayback(false);
        engine.setPlaybackRate(playbackRate);
        engine.applyEqualizerBands(eqBands);
        await engine.play();
        syncMediaSession();
      } catch {
        ytBridgeRef.current?.stop();
        activeEngineRef.current = 'html5';
        const fallbackBlob = generatePureVocalWavBlob(
          track.synthProfile ?? {
            notes: [220, 261.63, 293.66, 261.63, 220],
            bpm: 64,
            vowel: 'oh',
            layers: 2,
          },
          24
        );
        const objUrl = URL.createObjectURL(fallbackBlob);
        await engine.loadSource(objUrl, true);
        engine.applyEqualizerBands(eqBands);
        try {
          await engine.play();
        } catch {
          // Browser autoplay policy if triggered without gesture
        }
      }
    },
    [downloads, eqBands, playbackRate, volume]
  );

  const handlePlayToggle = useCallback(
    (track: VocalTrack, list?: VocalTrack[]) => {
      if (currentTrack?.id === track.id) {
        if (activeEngineRef.current === 'youtube') {
          if (isPlaying) {
            ytBridgeRef.current?.pause();
            setIsPlaying(false);
          } else {
            ytBridgeRef.current?.play();
          }
          return;
        }
        const engine = engineRef.current;
        if (!engine) return;
        if (isPlaying) {
          engine.pause();
        } else if (engine.getElement().src) {
          void engine.play();
        } else {
          void loadAndPlayTrack(track, list);
        }
      } else {
        void loadAndPlayTrack(track, list);
      }
    },
    [currentTrack?.id, isPlaying, loadAndPlayTrack]
  );

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      const nextIdx = Math.floor(Math.random() * queue.length);
      void loadAndPlayTrack(queue[nextIdx]);
      return;
    }
    const idx = queue.findIndex((item) => item.id === currentTrack?.id);
    const nextIdx = idx >= 0 ? (idx + 1) % queue.length : 0;
    void loadAndPlayTrack(queue[nextIdx]);
  }, [queue, shuffle, currentTrack?.id, loadAndPlayTrack]);

  const handlePrev = useCallback(() => {
    if (queue.length === 0) return;
    if (currentTime > 4) {
      if (activeEngineRef.current === 'youtube') {
        ytBridgeRef.current?.seek(0);
      } else {
        engineRef.current?.seek(0);
      }
      setCurrentTime(0);
      return;
    }
    const idx = queue.findIndex((item) => item.id === currentTrack?.id);
    const prevIdx = idx > 0 ? idx - 1 : queue.length - 1;
    void loadAndPlayTrack(queue[prevIdx]);
  }, [queue, currentTime, currentTrack?.id, loadAndPlayTrack]);

  // Auto-advance when either HTML5 or YouTube track finishes
  useEffect(() => {
    const onEnded = () => {
      if (repeatMode === 'one') {
        if (activeEngineRef.current === 'youtube') {
          ytBridgeRef.current?.seek(0);
          ytBridgeRef.current?.play();
        } else if (engineRef.current) {
          const el = engineRef.current.getElement();
          el.currentTime = 0;
          void el.play();
        }
      } else if (repeatMode === 'all' || queue.length > 1) {
        handleNext();
      } else {
        setIsPlaying(false);
      }
    };
    handleTrackEndedRef.current = onEnded;

    const el = engineRef.current?.getElement();
    if (!el) return;
    const onHtml5Ended = () => {
      if (activeEngineRef.current === 'html5') onEnded();
    };
    el.addEventListener('ended', onHtml5Ended);
    return () => el.removeEventListener('ended', onHtml5Ended);
  }, [repeatMode, queue.length, handleNext]);

  // Strict Universal Music-Free Search Handler (YouTube + SoundCloud + Archive + Curated Studio)
  const handleSearch = useCallback(
    async (
      overrideQuery?: string,
      overridePurity?: VocalPurityLevel | 'all',
      overrideBlocked?: string[]
    ) => {
      const q = overrideQuery !== undefined ? overrideQuery : searchQuery;
      const p = overridePurity !== undefined ? overridePurity : searchPurity;
      const blocked = overrideBlocked !== undefined ? overrideBlocked : customBlockedTerms;
      setSearchLoading(true);
      setSearchLoadingMore(false);
      setSearchError(null);
      setSearchPage(1);

      try {
        const params = new URLSearchParams({ q, purity: p, page: '1' });
        if (blocked.length > 0) {
          params.set('exclude', blocked.join(','));
        }
        const res = await fetch(`/api/search?${params.toString()}`);
        if (!res.ok) throw new Error('Search request failed');
        const data = (await res.json()) as SearchResponsePayload;
        setSearchResults(data.tracks);
        setBlockedTermsRemoved(data.blockedTermsRemoved);
        setCorrectedQuery(data.correctedQuery ?? null);
        setLiveSourceCount(data.liveSourceCount);
        setFilteredOutCount(data.filteredOutCount);
        setSearchPage(data.page ?? 1);
        setSearchHasMore(Boolean(data.hasMore));
      } catch {
        const sanitized = buildStrictVocalQuery(q, p, blocked);
        const offlineTracks = filterVocalTracks(VERIFIED_VOCAL_CATALOG, {
          query: sanitized.sanitizedQuery,
          purity: p,
          extraBlockedTerms: blocked,
        });
        setSearchResults(offlineTracks);
        setBlockedTermsRemoved(sanitized.blockedTermsRemoved);
        setCorrectedQuery(null);
        setLiveSourceCount(0);
        setFilteredOutCount(0);
        setSearchPage(1);
        setSearchHasMore(false);
        setSearchError(
          lang === 'ar'
            ? 'تعذر الاتصال بمحرك البحث المباشر — تم البحث في المكتبة الصافية المحلية.'
            : 'Live universal search offline — showing verified local vocal library results.'
        );
      } finally {
        setSearchLoading(false);
      }
    },
    [searchQuery, searchPurity, customBlockedTerms, lang]
  );

  const handleLoadMoreSearch = useCallback(async () => {
    const trimmed = searchQuery.trim();
    if (searchLoadingMore || searchLoading || !searchHasMore || trimmed.length < 2) return;
    const nextPage = Math.min(4, searchPage + 1);
    if (nextPage <= searchPage) {
      setSearchHasMore(false);
      return;
    }

    setSearchLoadingMore(true);
    try {
      const params = new URLSearchParams({
        q: trimmed,
        purity: searchPurity,
        page: String(nextPage),
      });
      if (customBlockedTerms.length > 0) {
        params.set('exclude', customBlockedTerms.join(','));
      }
      const res = await fetch(`/api/search?${params.toString()}`);
      if (!res.ok) throw new Error('Load more failed');
      const data = (await res.json()) as SearchResponsePayload;

      const existingIds = new Set(searchResults.map((tr) => tr.id));
      const uniqueAdditions = data.tracks.filter((tr) => !existingIds.has(tr.id));
      const newlyAdded = uniqueAdditions.length;

      if (newlyAdded > 0) {
        setSearchResults((prev) => {
          const prevIds = new Set(prev.map((tr) => tr.id));
          const safeAdditions = uniqueAdditions.filter((tr) => !prevIds.has(tr.id));
          return safeAdditions.length > 0 ? [...prev, ...safeAdditions] : prev;
        });
      }

      setSearchPage(nextPage);
      setLiveSourceCount((prev) => prev + newlyAdded);
      setFilteredOutCount((prev) => prev + (data.filteredOutCount || 0));
      setSearchHasMore(Boolean(data.hasMore) && nextPage < 4 && newlyAdded > 0);
    } catch {
      showToast(
        lang === 'ar'
          ? 'تعذر جلب المزيد من النتائج حالياً'
          : 'Could not load more results right now'
      );
    } finally {
      setSearchLoadingMore(false);
    }
  }, [
    searchQuery,
    searchPurity,
    searchResults,
    customBlockedTerms,
    searchLoadingMore,
    searchLoading,
    searchHasMore,
    searchPage,
    lang,
    showToast,
  ]);

  const handleAddCustomBlockedTerm = (term: string) => {
    const normalized = term.trim();
    if (!normalized || customBlockedTerms.includes(normalized)) return;
    const next = [...customBlockedTerms, normalized].slice(-8);
    setCustomBlockedTerms(next);
    saveCustomBlockedTerms(next);
    void handleSearch(searchQuery, searchPurity, next);
  };

  const handleRemoveCustomBlockedTerm = (term: string) => {
    const next = customBlockedTerms.filter((tItem) => tItem !== term);
    setCustomBlockedTerms(next);
    saveCustomBlockedTerms(next);
    void handleSearch(searchQuery, searchPurity, next);
  };

  const handleResetSearchFilters = () => {
    setSearchPurity('all');
    setSearchLangFilter('all');
    setSearchDurationFilter('all');
    setSearchSourceFilter('all');
    setSearchSortBy('relevance');
    void handleSearch(searchQuery, 'all');
  };

  // SnapTube-style Real Local Download Flow (In-App IndexedDB + Capacitor Phone Filesystem + Auto Offline Play)
  const handleConfirmDownload = useCallback(
    async (
      track: VocalTrack,
      format: DownloadFormat,
      autoPlayAfterSave = true,
      alsoExportFile = false
    ) => {
      setDownloadModalTrack(null);

      const updateJob = (patch: Partial<ActiveDownloadJob>) => {
        setActiveJobs((prev) => {
          const base: ActiveDownloadJob = prev[track.id] ?? {
            trackId: track.id,
            title: track.title,
            artist: track.artist,
            format,
            progress: 10,
            status: 'downloading',
          };
          return {
            ...prev,
            [track.id]: {
              ...base,
              ...patch,
            },
          };
        });
      };

      const clearJobAfter = (delayMs: number) => {
        setTimeout(() => {
          setActiveJobs((prev) => {
            const next = { ...prev };
            delete next[track.id];
            return next;
          });
        }, delayMs);
      };

      updateJob({ progress: 15, status: 'downloading' });

      try {
        let blob: Blob | null = null;
        let mimeType = format === 'wav-pure' ? 'audio/wav' : 'audio/mp4';

        // 1. Direct real SoundCloud vocal-only audio download (.m4a / .mp3)
        if (track.soundcloudTrackId) {
          try {
            updateJob({ progress: 38 });
            const res = await fetch(
              `/api/sc-audio/${encodeURIComponent(track.soundcloudTrackId)}?download=1&filename=${encodeURIComponent(track.title)}`
            );
            if (res.ok) {
              const fetched = await res.blob();
              if (fetched.size > 10_000) {
                blob = fetched;
                mimeType = fetched.type || 'audio/mp4';
              }
            }
          } catch {
            blob = null;
          }
        }

        // 2. For YouTube results: first look for an exact-match vocal-only SoundCloud copy,
        //    then on Android APK use native phone CapacitorHttp direct YouTube audio download.
        if (!blob && track.youtubeVideoId) {
          try {
            updateJob({ progress: 30 });
            const matchRes = await fetch(
              `/api/find-download?q=${encodeURIComponent(`${track.title} ${track.artist}`)}`
            );
            if (matchRes.ok) {
              const matchData = (await matchRes.json()) as {
                soundcloudTrackId?: string | null;
              };
              const scId = matchData.soundcloudTrackId;
              if (scId) {
                updateJob({ progress: 52 });
                const audioRes = await fetch(
                  `/api/sc-audio/${encodeURIComponent(scId)}?download=1&filename=${encodeURIComponent(track.title)}`
                );
                if (audioRes.ok) {
                  const fetched = await audioRes.blob();
                  if (fetched.size > 10_000) {
                    blob = fetched;
                    mimeType = fetched.type || 'audio/mp4';
                  }
                }
              }
            }
          } catch {
            blob = null;
          }

          if (!blob && isCapacitorNative()) {
            updateJob({ progress: 58 });
            const nativeYt = await downloadYouTubeAudioOnNativePhone(track.youtubeVideoId);
            if (nativeYt) {
              blob = nativeYt.blob;
              mimeType = nativeYt.mimeType;
            }
          }

          // Never save a fake synthesized hum for a YouTube song — be transparent and keep playing live
          if (!blob) {
            clearJobAfter(100);
            showToast(
              lang === 'ar'
                ? 'هذا المقطع من يوتيوب يعمل للاستماع المباشر الآن — للتحميل أوفلاين على الهاتف اختر نتيجة «تحميل مباشر» أو استخدم نسخة Android APK'
                : 'This YouTube track streams live in-app — choose a Direct Download result or install the Android APK for direct YouTube offline saving'
            );
            return;
          }
        }

        // 3. Direct SSRF-protected Archive.org stream download
        if (!blob && track.remoteUrl) {
          try {
            updateJob({ progress: 42 });
            const res = await fetch(
              `/api/stream?url=${encodeURIComponent(track.remoteUrl)}&download=1&filename=${encodeURIComponent(track.title)}`
            );
            if (res.ok) {
              blob = await res.blob();
              mimeType = blob.type || 'audio/mpeg';
            }
          } catch {
            blob = null;
          }
        }

        // 4. Built-in verified studio catalog tracks
        if (!blob && track.source === 'catalog') {
          updateJob({ progress: 58 });
          const synthDuration = format === 'mp3-128' ? 18 : 28;
          blob = generatePureVocalWavBlob(
            track.synthProfile ?? {
              notes: [220, 246.94, 261.63, 293.66, 261.63, 220],
              bpm: 64,
              vowel: 'ah',
              layers: 2,
            },
            synthDuration
          );
          mimeType = 'audio/wav';
        }

        if (!blob) {
          clearJobAfter(100);
          showToast(
            lang === 'ar'
              ? 'تعذر تنزيل الملف الصوتي حالياً، جرّب مقطعاً آخر'
              : 'Could not download audio stream right now'
          );
          return;
        }

        updateJob({ progress: 85, status: 'saving' });

        const savedRecord = await saveOfflineTrack(
          {
            id: track.id,
            track,
            format,
            sizeBytes: blob.size,
            mimeType,
            downloadedAt: Date.now(),
          },
          blob
        );

        setDownloads((prev) => [
          savedRecord,
          ...prev.filter((item) => item.id !== savedRecord.id),
        ]);

        updateJob({ progress: 100, status: 'done' });

        if (alsoExportFile) {
          await exportBlobToDeviceDisk(savedRecord.id, track.title, mimeType, savedRecord);
        }

        if (autoPlayAfterSave) {
          void loadAndPlayTrack(track, undefined, blob);
        }

        showToast(
          lang === 'ar'
            ? autoPlayAfterSave
              ? `تم حفظ "${track.title}" على جهازك وجاري تشغيله أوفلاين داخل التطبيق`
              : `تم حفظ "${track.title}" على جهازك ويعمل بدون إنترنت`
            : autoPlayAfterSave
            ? `Saved "${track.title}" to your device — now playing offline in-app`
            : `Saved "${track.title}" locally for offline playback`
        );

        clearJobAfter(1200);
      } catch {
        updateJob({
          status: 'error',
          errorMessage: lang === 'ar' ? 'تعذر حفظ الملف محلياً' : 'Local save failed',
        });
        showToast(lang === 'ar' ? 'تعذر إكمال التحميل المحلي' : 'Could not complete download');
      }
    },
    [lang, showToast, loadAndPlayTrack]
  );

  // Batch Save All Filtered Vocal Results into Local Device Storage
  const handleBatchDownload = useCallback(
    async (tracksToSave: VocalTrack[]) => {
      const eligible = isCapacitorNative()
        ? tracksToSave
        : tracksToSave.filter((tr) => tr.source !== 'youtube');
      const capped = eligible.slice(0, 6);
      if (capped.length === 0) {
        showToast(
          lang === 'ar'
            ? 'اختر مصدر «ساوند كلاود — تحميل مباشر» لحفظ عدة مقاطع أوفلاين دفعة واحدة'
            : 'Filter by SoundCloud Direct Download to batch-save multiple tracks offline'
        );
        return;
      }
      showToast(
        lang === 'ar'
          ? `جاري حفظ ${capped.length} مقاطع صافية على جهازك للتشغيل أوفلاين...`
          : `Saving ${capped.length} pure vocal tracks to your device...`
      );
      for (const tr of capped) {
        await handleConfirmDownload(tr, 'mp3-320', false, false);
      }
    },
    [handleConfirmDownload, lang, showToast]
  );

  // Import user's own local audio files from device
  const handleLocalFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const id = `local-${Date.now()}`;
    const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
    const localTrack: VocalTrack = {
      id,
      title: cleanTitle,
      artist: lang === 'ar' ? 'ملف محلي من الجهاز' : 'Local Device File',
      album: lang === 'ar' ? 'ملفات الجهاز' : 'Device Storage',
      durationSec: 180,
      purity: 'pure-vocal',
      category: 'local',
      source: 'local',
      coverUrl: COVER_ACAPELLA,
      bitrateKbps: 320,
      language: lang,
      verifiedReason: lang === 'ar' ? 'ملف محلي مستورد من الجهاز' : 'Imported local audio file',
    };

    try {
      const saved = await saveOfflineTrack(
        {
          id,
          track: localTrack,
          format: 'wav-pure',
          sizeBytes: file.size,
          mimeType: file.type || 'audio/mpeg',
          downloadedAt: Date.now(),
          isLocalImport: true,
        },
        file
      );
      setDownloads((prev) => [saved, ...prev]);
      setActiveTab('library');
      showToast(
        lang === 'ar'
          ? `تم استيراد "${cleanTitle}" إلى مكتبتك المحلية`
          : `Imported "${cleanTitle}" into your local library`
      );
      void loadAndPlayTrack(localTrack);
    } catch {
      showToast(lang === 'ar' ? 'تعذر قراءة الملف الصوتي' : 'Could not read audio file');
    }
  };

  const handleDeleteDownload = async (trackId: string) => {
    const target = downloads.find((d) => d.id === trackId);
    await deleteOfflineTrack(trackId, target?.nativeRelativePath);
    setDownloads((prev) => prev.filter((item) => item.id !== trackId));
    showToast(lang === 'ar' ? 'تم حذف النسخة المحلية' : 'Removed local copy');
  };

  const handleClearAllDownloads = async () => {
    await clearAllOfflineTracks(downloads);
    setDownloads([]);
    showToast(lang === 'ar' ? 'تم تفريغ جميع الملفات المحلية' : 'Cleared all local offline files');
  };

  const handleRequestNativePermission = async () => {
    const res = await requestNativeStoragePermission();
    const refreshed = await getStorageEnvironmentInfo(downloads);
    setStorageInfo(refreshed);
    showToast(
      res === 'granted'
        ? lang === 'ar'
          ? 'تم منح إذن التخزين على الجهاز'
          : 'Device storage permission granted'
        : lang === 'ar'
        ? 'تم التبديل إلى التخزين المحلي الآمن'
        : 'Using local browser vault storage'
    );
  };

  const handleExportDisk = async (trackId: string) => {
    const rec = downloads.find((d) => d.id === trackId);
    if (!rec) return;
    const ok = await exportBlobToDeviceDisk(rec.id, rec.track.title, rec.mimeType, rec);
    if (ok) {
      showToast(
        lang === 'ar' ? 'تم تصدير الملف الصوتي إلى جهازك' : 'Audio file exported to your device'
      );
    }
  };

  const handleToggleFavorite = (trackId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      saveFavorites(Array.from(next));
      return next;
    });
  };

  const handleCreatePlaylist = (name: string) => {
    const created: UserPlaylist = {
      id: `pl-${Date.now()}`,
      name,
      trackIds: [],
      createdAt: Date.now(),
    };
    setPlaylists((prev) => {
      const next = [created, ...prev];
      savePlaylists(next);
      return next;
    });
    showToast(lang === 'ar' ? `تم إنشاء قائمة "${name}"` : `Created playlist "${name}"`);
  };

  const handleDeletePlaylist = (playlistId: string) => {
    setPlaylists((prev) => {
      const next = prev.filter((p) => p.id !== playlistId);
      savePlaylists(next);
      return next;
    });
  };

  const handleAddTrackToPlaylist = (playlistId: string, track: VocalTrack) => {
    setPlaylists((prev) => {
      const next = prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (pl.trackIds.includes(track.id)) return pl;
        return { ...pl, trackIds: [...pl.trackIds, track.id] };
      });
      savePlaylists(next);
      return next;
    });
    setPlaylistPickerTrack(null);
    showToast(
      lang === 'ar' ? `تمت إضافة "${track.title}" للقائمة` : `Added "${track.title}" to playlist`
    );
  };

  const handleSelectEqPreset = (preset: Exclude<EqualizerPresetId, 'custom'>) => {
    setEqPreset(preset);
    const nextBands = createInitialBands(preset);
    setEqBands(nextBands);
    engineRef.current?.applyEqualizerBands(nextBands);
  };

  const handleChangeEqBand = (idx: number, gainDb: number) => {
    setEqPreset('custom');
    setEqBands((prev) => {
      const next = prev.map((b, i) => (i === idx ? { ...b, gainDb } : b));
      engineRef.current?.applyEqualizerBands(next);
      return next;
    });
  };

  // Derived Maps & Filtered Lists
  const downloadedIds = useMemo(() => new Set(downloads.map((d) => d.id)), [downloads]);
  const localImports = useMemo(
    () => downloads.filter((d) => d.isLocalImport || d.track.source === 'local'),
    [downloads]
  );

  const discoverTracks = useMemo(
    () =>
      filterVocalTracks(VERIFIED_VOCAL_CATALOG, {
        purity: discoverPurity,
        category: discoverCategory,
      }),
    [discoverPurity, discoverCategory]
  );

  const allTracksMap = useMemo(() => {
    const map = new Map<string, VocalTrack>();
    for (const tr of VERIFIED_VOCAL_CATALOG) map.set(tr.id, tr);
    for (const tr of searchResults) map.set(tr.id, tr);
    for (const rec of downloads) map.set(rec.track.id, rec.track);
    return map;
  }, [searchResults, downloads]);

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'discover', label: t.navDiscover, icon: <Compass className="h-5 w-5" /> },
    { id: 'search', label: t.navSearch, icon: <Search className="h-5 w-5" /> },
    { id: 'downloads', label: t.navDownloads, icon: <Download className="h-5 w-5" /> },
    { id: 'library', label: t.navLibrary, icon: <Library className="h-5 w-5" /> },
  ];

  const currentDisplayTitle =
    currentTrack && lang === 'en' && currentTrack.titleEn
      ? currentTrack.titleEn
      : currentTrack?.title ?? '';

  return (
    <div className="min-h-screen bg-[var(--nb-canvas)] text-[var(--nb-ink)]">
      {/* Hidden native file input for importing local audio */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        onChange={handleLocalFilePicked}
        className="hidden"
      />

      {/* Top Navigation Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-[var(--nb-border)] bg-[var(--nb-canvas)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-13 md:h-16 max-w-[1380px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('discover')}
            aria-label={t.brand}
            className="inline-flex items-center whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--nb-accent)] rounded-xl"
          >
            <BrandLogo lang={lang} />
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links (Desktop) */}
          <nav
            aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Primary navigation'}
            className="hidden md:flex items-center gap-8"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-[var(--nb-ink)] font-semibold'
                      : 'text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]'
                  }`}
                >
                  {item.label}
                  {item.id === 'downloads' && downloads.length > 0 && (
                    <span className="ms-1.5 font-mono text-xs tabular-nums text-[var(--nb-accent-text)]">
                      ({downloads.length})
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[var(--nb-accent)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="hidden md:inline-flex h-10 px-4 items-center gap-2 rounded-xl bg-[var(--nb-accent)] hover:bg-[var(--nb-accent-hover)] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{t.importLocal}</span>
            </button>

            {/* Mobile single right contextual button: Settings / APK */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t.settingsTitle}
              className="flex md:hidden h-11 w-11 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace: 1440px Dual-Column Acoustic Studio Layout */}
      <main className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8 pb-28 md:pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-8 lg:gap-10 items-start">
          {/* Primary Active View Column */}
          <div className="min-w-0">
            {activeTab === 'discover' && (
              <DiscoverView
                tracks={discoverTracks}
                purityFilter={discoverPurity}
                categoryFilter={discoverCategory}
                onChangePurity={setDiscoverPurity}
                onChangeCategory={setDiscoverCategory}
                onGoSearch={() => setActiveTab('search')}
                onPlayAll={() => {
                  const first = discoverTracks[0] ?? VERIFIED_VOCAL_CATALOG[0];
                  if (first) void loadAndPlayTrack(first, discoverTracks);
                }}
                lang={lang}
                currentTrackId={currentTrack?.id ?? null}
                isPlaying={isPlaying}
                favorites={favorites}
                downloadedIds={downloadedIds}
                activeJobs={activeJobs}
                onPlayToggle={handlePlayToggle}
                onRequestDownload={setDownloadModalTrack}
                onToggleFavorite={handleToggleFavorite}
                onAddToPlaylist={setPlaylistPickerTrack}
              />
            )}

            {activeTab === 'search' && (
              <SearchView
                query={searchQuery}
                purityFilter={searchPurity}
                languageFilter={searchLangFilter}
                durationFilter={searchDurationFilter}
                sourceFilter={searchSourceFilter}
                sortBy={searchSortBy}
                customBlockedTerms={customBlockedTerms}
                results={searchResults}
                loading={searchLoading}
                hasMore={searchHasMore}
                loadingMore={searchLoadingMore}
                onLoadMore={handleLoadMoreSearch}
                error={searchError}
                blockedTermsRemoved={blockedTermsRemoved}
                correctedQuery={correctedQuery}
                liveSourceCount={liveSourceCount}
                filteredOutCount={filteredOutCount}
                onQueryChange={setSearchQuery}
                onPurityChange={setSearchPurity}
                onLanguageFilterChange={setSearchLangFilter}
                onDurationFilterChange={setSearchDurationFilter}
                onSourceFilterChange={setSearchSourceFilter}
                onSortByChange={setSearchSortBy}
                onAddCustomBlockedTerm={handleAddCustomBlockedTerm}
                onRemoveCustomBlockedTerm={handleRemoveCustomBlockedTerm}
                onResetFilters={handleResetSearchFilters}
                onBatchDownload={handleBatchDownload}
                onSubmitSearch={handleSearch}
                lang={lang}
                currentTrackId={currentTrack?.id ?? null}
                isPlaying={isPlaying}
                favorites={favorites}
                downloadedIds={downloadedIds}
                activeJobs={activeJobs}
                onPlayToggle={handlePlayToggle}
                onRequestDownload={setDownloadModalTrack}
                onToggleFavorite={handleToggleFavorite}
                onAddToPlaylist={setPlaylistPickerTrack}
              />
            )}

            {activeTab === 'downloads' && (
              <DownloadsView
                downloads={downloads}
                storageInfo={storageInfo}
                onExportDisk={handleExportDisk}
                onDeleteDownload={handleDeleteDownload}
                onClearAllDownloads={handleClearAllDownloads}
                onRequestNativePermission={handleRequestNativePermission}
                onGoDiscover={() => setActiveTab('discover')}
                lang={lang}
                currentTrackId={currentTrack?.id ?? null}
                isPlaying={isPlaying}
                favorites={favorites}
                downloadedIds={downloadedIds}
                activeJobs={activeJobs}
                onPlayToggle={handlePlayToggle}
                onRequestDownload={setDownloadModalTrack}
                onToggleFavorite={handleToggleFavorite}
                onAddToPlaylist={setPlaylistPickerTrack}
              />
            )}

            {activeTab === 'library' && (
              <LibraryView
                allTracksMap={allTracksMap}
                localImports={localImports}
                playlists={playlists}
                onCreatePlaylist={handleCreatePlaylist}
                onDeletePlaylist={handleDeletePlaylist}
                onTriggerLocalImport={() => fileInputRef.current?.click()}
                onOpenSettings={() => setSettingsOpen(true)}
                onDeleteDownload={handleDeleteDownload}
                lang={lang}
                currentTrackId={currentTrack?.id ?? null}
                isPlaying={isPlaying}
                favorites={favorites}
                downloadedIds={downloadedIds}
                activeJobs={activeJobs}
                onPlayToggle={handlePlayToggle}
                onRequestDownload={setDownloadModalTrack}
                onToggleFavorite={handleToggleFavorite}
                onAddToPlaylist={setPlaylistPickerTrack}
              />
            )}
          </div>

          {/* Desktop Dedicated Sticky Studio Player & Equalizer Column */}
          <aside className="hidden lg:block sticky top-22 space-y-3">
            <StudioPlayerPanel
              track={currentTrack}
              queue={queue}
              lang={lang}
              isPlaying={isPlaying}
              isOfflinePlayback={isOfflinePlayback}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              playbackRate={playbackRate}
              repeatMode={repeatMode}
              shuffle={shuffle}
              sleepMinutesLeft={sleepMinutesLeft}
              eqPreset={eqPreset}
              eqBands={eqBands}
              isFavorite={Boolean(currentTrack && favorites.has(currentTrack.id))}
              isDownloaded={Boolean(currentTrack && downloadedIds.has(currentTrack.id))}
              visualizerBars={visualizerBars}
              onPlayPause={() => {
                if (currentTrack) handlePlayToggle(currentTrack);
              }}
              onNext={handleNext}
              onPrev={handlePrev}
              onSeek={(sec) => {
                if (activeEngineRef.current === 'youtube') {
                  ytBridgeRef.current?.seek(sec);
                } else {
                  engineRef.current?.seek(sec);
                }
                setCurrentTime(sec);
              }}
              onVolumeChange={(v) => {
                setVolume(v);
                engineRef.current?.setVolume(v);
                ytBridgeRef.current?.setVolume(v);
              }}
              onPlaybackRateChange={(r) => {
                setPlaybackRate(r);
                engineRef.current?.setPlaybackRate(r);
                ytBridgeRef.current?.setPlaybackRate(r);
              }}
              onToggleRepeat={() =>
                setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
              }
              onToggleShuffle={() => setShuffle((s) => !s)}
              onSelectEqPreset={handleSelectEqPreset}
              onChangeEqBand={handleChangeEqBand}
              onToggleFavorite={handleToggleFavorite}
              onRequestDownload={setDownloadModalTrack}
              onSelectQueueTrack={(tr) => void loadAndPlayTrack(tr)}
              onSetSleepTimer={setSleepMinutesLeft}
            />

            {/* Quiet Settings / Theme / APK trigger below desktop studio console */}
            <div className="flex items-center justify-between px-1.5 text-xs text-[var(--nb-ink-muted)]">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1.5 hover:text-[var(--nb-ink)] transition-colors whitespace-nowrap"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ar' ? 'المظهر واللغة وإعدادات Android APK' : 'Theme, Language & APK'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                className="hover:text-[var(--nb-ink)] transition-colors whitespace-nowrap"
              >
                {theme === 'dark'
                  ? lang === 'ar'
                    ? 'الوضع الفاتح'
                    : 'Light Mode'
                  : lang === 'ar'
                  ? 'الوضع الداكن'
                  : 'Dark Mode'}
              </button>
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Docked Compact Now-Playing Bar (visible once user plays or saves a track) */}
      {currentTrack && (isPlaying || hasStartedPlayback) && (
        <div className="lg:hidden fixed bottom-[66px] inset-x-3 z-30">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--nb-border-strong)] bg-[var(--nb-surface)]/95 backdrop-blur-md px-3 py-2 shadow-lg">
            <button
              type="button"
              onClick={() => setMobilePlayerOpen(true)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-start"
            >
              <img
                src={currentTrack.coverUrl}
                alt={currentDisplayTitle}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-lg object-cover shrink-0 border border-[var(--nb-border)]"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--nb-ink)]">
                  {currentDisplayTitle}
                </p>
                <p className="truncate text-[11px] text-[var(--nb-ink-muted)]">
                  {currentTrack.artist}
                  {isOfflinePlayback && (
                    <span className="ms-1.5 text-[var(--nb-brass)] font-medium">
                      · {lang === 'ar' ? 'أوفلاين من الجهاز' : 'Offline'}
                    </span>
                  )}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMobilePlayerOpen(true)}
                aria-label={t.equalizer}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
              >
                <Sliders className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handlePlayToggle(currentTrack)}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--nb-accent)] text-white"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current ms-0.5" />
                )}
              </button>
              {!isPlaying && (
                <button
                  type="button"
                  onClick={() => setHasStartedPlayback(false)}
                  aria-label={t.cancel}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (44px+ touch targets, <= 15% sticky cap) */}
      <nav
        aria-label={lang === 'ar' ? 'شريط التنقل السفلي' : 'Bottom navigation'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-15 pb-safe border-t border-[var(--nb-border)] bg-[var(--nb-canvas)]/95 backdrop-blur-md"
      >
        <div className="grid h-full grid-cols-4 items-center">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex h-full flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-[var(--nb-accent-text)] font-semibold'
                    : 'text-[var(--nb-ink-muted)]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-5 h-0.5 bg-[var(--nb-accent)] rounded-b-full" />
                )}
                {item.icon}
                <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Full-Screen Studio Player Sheet */}
      {mobilePlayerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-[var(--nb-canvas)]"
          role="dialog"
          aria-modal="true"
          aria-label={t.nowPlaying}
        >
          <StudioPlayerPanel
            track={currentTrack}
            queue={queue}
            lang={lang}
            isPlaying={isPlaying}
            isOfflinePlayback={isOfflinePlayback}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            playbackRate={playbackRate}
            repeatMode={repeatMode}
            shuffle={shuffle}
            sleepMinutesLeft={sleepMinutesLeft}
            eqPreset={eqPreset}
            eqBands={eqBands}
            isFavorite={Boolean(currentTrack && favorites.has(currentTrack.id))}
            isDownloaded={Boolean(currentTrack && downloadedIds.has(currentTrack.id))}
            visualizerBars={visualizerBars}
            onPlayPause={() => {
              if (currentTrack) handlePlayToggle(currentTrack);
            }}
            onNext={handleNext}
            onPrev={handlePrev}
            onSeek={(sec) => {
              if (activeEngineRef.current === 'youtube') {
                ytBridgeRef.current?.seek(sec);
              } else {
                engineRef.current?.seek(sec);
              }
              setCurrentTime(sec);
            }}
            onVolumeChange={(v) => {
              setVolume(v);
              engineRef.current?.setVolume(v);
              ytBridgeRef.current?.setVolume(v);
            }}
            onPlaybackRateChange={(r) => {
              setPlaybackRate(r);
              engineRef.current?.setPlaybackRate(r);
              ytBridgeRef.current?.setPlaybackRate(r);
            }}
            onToggleRepeat={() =>
              setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
            }
            onToggleShuffle={() => setShuffle((s) => !s)}
            onSelectEqPreset={handleSelectEqPreset}
            onChangeEqBand={handleChangeEqBand}
            onToggleFavorite={handleToggleFavorite}
            onRequestDownload={setDownloadModalTrack}
            onSelectQueueTrack={(tr) => void loadAndPlayTrack(tr)}
            onSetSleepTimer={setSleepMinutesLeft}
            isMobileSheet={true}
            onCloseMobileSheet={() => setMobilePlayerOpen(false)}
          />
        </div>
      )}

      {/* Local Download Quality Sheet */}
      <DownloadSheet
        track={downloadModalTrack}
        lang={lang}
        onClose={() => setDownloadModalTrack(null)}
        onConfirm={handleConfirmDownload}
      />

      {/* Add-to-Playlist Picker Modal */}
      {playlistPickerTrack && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[var(--nb-surface)] border border-[var(--nb-border-strong)] p-5 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--nb-border-strong)] sm:hidden" />
            <div className="flex items-center justify-between pb-3 border-b border-[var(--nb-border)]">
              <h3 className="font-display text-base font-bold text-[var(--nb-ink)]">
                {lang === 'ar' ? 'إضافة إلى قائمة تشغيل' : 'Add to Playlist'}
              </h3>
              <button
                type="button"
                onClick={() => setPlaylistPickerTrack(null)}
                aria-label={t.cancel}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] hover:bg-[var(--nb-surface-muted)] transition-colors"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="mt-3 divide-y divide-[var(--nb-border)]">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => handleAddTrackToPlaylist(pl.id, playlistPickerTrack)}
                  className="flex w-full items-center justify-between px-2 py-3 text-sm font-medium text-[var(--nb-ink)] hover:text-[var(--nb-accent-text)] transition-colors"
                >
                  <span className="truncate">{pl.name}</span>
                  <span className="font-mono text-xs tabular-nums text-[var(--nb-ink-muted)]">
                    {pl.trackIds.length}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Settings & Capacitor Android APK Modal */}
      <SettingsApkModal
        open={settingsOpen}
        lang={lang}
        theme={theme}
        onClose={() => setSettingsOpen(false)}
        onChangeTheme={setTheme}
        onChangeLang={setLang}
      />

      {/* Live Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 start-4 end-4 sm:end-auto sm:max-w-md z-50 rounded-xl bg-[var(--nb-ink)] text-[var(--nb-canvas)] border border-[var(--nb-border-strong)] px-4 py-3 text-xs font-medium shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
