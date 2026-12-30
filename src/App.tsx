import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Download,
  Library,
  Pause,
  Play,
  Search,
  Settings,
  SkipForward,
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
  loadSavedTracksMeta,
  requestNativeStoragePermission,
  saveCustomBlockedTerms,
  saveFavorites,
  saveOfflineTrack,
  savePlaylists,
  saveTracksMeta,
} from './services/localStorageDb';
import { downloadYouTubeAudioOnNativePhone } from './services/nativeCapacitorDownloader';
import {
  downloadSoundCloudAudioNative,
  findMatchingSoundCloudTrackNative,
} from './services/nativeSoundCloud';
import {
  fetchArchiveBlobDirect,
  searchUniversalVocalTracks,
} from './services/universalSearch';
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
  const [savedTracksMeta, setSavedTracksMeta] = useState<Record<string, VocalTrack>>(() =>
    loadSavedTracksMeta()
  );
  const [playlistPickerTrack, setPlaylistPickerTrack] = useState<VocalTrack | null>(null);

  // Player & Equalizer State (Dual-Engine: HTML5 Web Audio + Hidden YouTube Audio Bridge)
  const engineRef = useRef<VocalAudioEngine | null>(null);
  const ytBridgeRef = useRef<YouTubeAudioBridge | null>(null);
  const activeEngineRef = useRef<'html5' | 'youtube'>('html5');
  const playbackReqIdRef = useRef(0);
  const searchReqIdRef = useRef(0);
  const handleTrackEndedRef = useRef<() => void>(() => {});
  const handleYtFallbackRef = useRef<(code: number) => void>(() => {});
  const loopRef = useRef<{ a: number | null; b: number | null }>({ a: null, b: null });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [queue, setQueue] = useState<VocalTrack[]>(VERIFIED_VOCAL_CATALOG);
  const [currentTrack, setCurrentTrack] = useState<VocalTrack | null>(VERIFIED_VOCAL_CATALOG[0]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
  const [isOfflinePlayback, setIsOfflinePlayback] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(VERIFIED_VOCAL_CATALOG[0].durationSec);
  const [bufferedRatio, setBufferedRatio] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [shuffle, setShuffle] = useState(false);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [eqPreset, setEqPreset] = useState<EqualizerPresetId>('vocal-clarity');
  const [eqBands, setEqBands] = useState<EqualizerBand[]>(() => createInitialBands('vocal-clarity'));
  const [eqEnabled, setEqEnabled] = useState(true);
  const [compressorEnabled, setCompressorEnabled] = useState(true);
  const [preampDb, setPreampDb] = useState(0);

  useEffect(() => {
    loopRef.current = { a: loopA, b: loopB };
  }, [loopA, loopB]);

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

  const rememberTrackMeta = useCallback((track: VocalTrack) => {
    setSavedTracksMeta((prev) => {
      if (prev[track.id]?.title === track.title && prev[track.id]?.coverUrl === track.coverUrl) {
        return prev;
      }
      const next = { ...prev, [track.id]: track };
      saveTracksMeta(next);
      return next;
    });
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
      if (activeEngineRef.current !== 'html5') return;
      const cur = el.currentTime || 0;
      const { a, b } = loopRef.current;
      if (a !== null && b !== null && b > a + 0.5 && cur >= b) {
        engine.seek(a);
        setCurrentTime(a);
        return;
      }
      setCurrentTime(cur);
      setBufferedRatio(engine.getBufferedRatio());
    };
    const onProgress = () => {
      if (activeEngineRef.current === 'html5') {
        setBufferedRatio(engine.getBufferedRatio());
      }
    };
    const onMeta = () => {
      if (activeEngineRef.current === 'html5' && Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
    };
    const onWaiting = () => {
      if (activeEngineRef.current === 'html5') setIsBuffering(true);
    };
    const onCanPlay = () => {
      if (activeEngineRef.current === 'html5') setIsBuffering(false);
    };
    const onPlay = () => {
      if (activeEngineRef.current === 'html5') {
        setIsPlaying(true);
        setIsBuffering(false);
        setPlaybackError(null);
      }
    };
    const onPause = () => {
      if (activeEngineRef.current === 'html5') {
        setIsPlaying(false);
        setIsBuffering(false);
      }
    };
    const onError = () => {
      if (activeEngineRef.current === 'html5' && el.src) {
        setIsPlaying(false);
        setIsBuffering(false);
      }
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('progress', onProgress);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('waiting', onWaiting);
    el.addEventListener('canplay', onCanPlay);
    el.addEventListener('playing', onPlay);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('error', onError);

    const ytBridge = new YouTubeAudioBridge({
      onPlay: () => {
        if (activeEngineRef.current === 'youtube') {
          setIsPlaying(true);
          setIsBuffering(false);
          setPlaybackError(null);
        }
      },
      onPause: () => {
        if (activeEngineRef.current === 'youtube') {
          setIsPlaying(false);
          setIsBuffering(false);
        }
      },
      onBuffering: () => {
        if (activeEngineRef.current === 'youtube') {
          setIsBuffering(true);
        }
      },
      onEnded: () => {
        if (activeEngineRef.current === 'youtube') {
          handleTrackEndedRef.current();
        }
      },
      onTimeUpdate: (cur, dur, buf) => {
        if (activeEngineRef.current !== 'youtube') return;
        const { a, b } = loopRef.current;
        if (a !== null && b !== null && b > a + 0.5 && cur >= b) {
          ytBridge.seek(a);
          setCurrentTime(a);
          return;
        }
        setCurrentTime(cur);
        if (dur > 0) setDuration(dur);
        setBufferedRatio(buf);
      },
      onError: (code) => {
        if (activeEngineRef.current === 'youtube') {
          setIsPlaying(false);
          setIsBuffering(false);
          handleYtFallbackRef.current(code);
        }
      },
    });
    ytBridgeRef.current = ytBridge;

    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('progress', onProgress);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('waiting', onWaiting);
      el.removeEventListener('canplay', onCanPlay);
      el.removeEventListener('playing', onPlay);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('error', onError);
      engine.dispose();
      ytBridge.dispose();
      ytBridgeRef.current = null;
    };
  }, []);

  // Zero-re-render 60fps spectrum sampler consumed directly by StudioPlayerPanel's Canvas
  const getAudioBars = useCallback((barCount: number): number[] => {
    if (activeEngineRef.current === 'youtube') {
      const tNow = performance.now() / 190;
      return Array.from({ length: barCount }, (_, i) => {
        const mid = (barCount - 1) / 2;
        const centerBoost = 1 - Math.abs(i - mid) / (mid + 2);
        const wave =
          0.38 +
          0.3 * Math.sin(tNow + i * 0.44) +
          0.18 * Math.cos(tNow * 1.65 - i * 0.28) +
          0.1 * Math.sin(tNow * 2.4 + i * 0.9);
        return Math.max(0.1, Math.min(0.95, wave * (0.62 + centerBoost * 0.48)));
      });
    }
    if (engineRef.current) {
      return engineRef.current.getFrequencyBars(barCount);
    }
    return new Array<number>(barCount).fill(0.08);
  }, []);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepMinutesLeft === null) return;
    const timer = setInterval(() => {
      setSleepMinutesLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          engineRef.current?.pause();
          ytBridgeRef.current?.pause();
          showToast(lang === 'ar' ? 'انتهى مؤقت النوم' : 'Sleep timer ended');
          return null;
        }
        return prev - 1;
      });
    }, 60_000);
    return () => clearInterval(timer);
  }, [sleepMinutesLeft, lang, showToast]);

  // Resolve and play a track (Offline Local -> SoundCloud Direct -> YouTube Bridge -> Archive -> Built-in Studio Catalog)
  const loadAndPlayTrack = useCallback(
    async (track: VocalTrack, customQueue?: VocalTrack[], directOfflineBlob?: Blob) => {
      const reqId = ++playbackReqIdRef.current;

      if (customQueue && customQueue.length > 0) {
        setQueue(customQueue);
      }
      setCurrentTrack(track);
      setHasStartedPlayback(true);
      setCurrentTime(0);
      setDuration(track.durationSec);
      setBufferedRatio(0);
      setLoopA(null);
      setLoopB(null);
      setPlaybackError(null);
      setIsBuffering(true);

      const engine = engineRef.current;
      if (!engine) return;

      const downloadedRec = downloads.find((d) => d.id === track.id);

      const applyDspChain = () => {
        engine.setPlaybackRate(playbackRate);
        engine.setEqEnabled(eqEnabled);
        engine.setCompressorEnabled(compressorEnabled);
        engine.setPreampDb(preampDb);
        engine.applyEqualizerBands(eqBands);
      };

      const syncMediaSession = () => {
        if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.artist,
            album: track.album,
            artwork: track.coverUrl
              ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
              : [],
          });
        }
      };

      try {
        // 1. Prefer locally saved offline Blob from IndexedDB / Capacitor Filesystem
        const offlineBlob =
          directOfflineBlob ?? (await getOfflineAudioBlob(track.id, downloadedRec));
        if (playbackReqIdRef.current !== reqId) return;

        if (offlineBlob) {
          ytBridgeRef.current?.stop();
          activeEngineRef.current = 'html5';
          const objUrl = URL.createObjectURL(offlineBlob);
          await engine.loadSource(objUrl, true);
          if (playbackReqIdRef.current !== reqId) return;
          setIsOfflinePlayback(true);
          applyDspChain();
          await engine.play();
          setIsBuffering(false);
          syncMediaSession();
          return;
        }

        // 2. Direct real SoundCloud vocal-only audio stream (full 5-band Vocal EQ & 60fps FFT Spectrum)
        if (track.soundcloudTrackId) {
          ytBridgeRef.current?.stop();
          activeEngineRef.current = 'html5';
          if (isCapacitorNative()) {
            const nativeSc = await downloadSoundCloudAudioNative(track.soundcloudTrackId);
            if (playbackReqIdRef.current !== reqId) return;
            if (!nativeSc) {
              throw new Error('Native SoundCloud audio unavailable');
            }
            const objUrl = URL.createObjectURL(nativeSc.blob);
            await engine.loadSource(objUrl, true);
          } else {
            const scUrl = `/api/sc-audio/${encodeURIComponent(track.soundcloudTrackId)}`;
            await engine.loadSource(scUrl, false);
          }
          if (playbackReqIdRef.current !== reqId) return;
          setIsOfflinePlayback(false);
          applyDspChain();
          await engine.play();
          setIsBuffering(false);
          syncMediaSession();
          return;
        }

        // 3. Direct YouTube vocal-only playback via hidden YouTube Audio Bridge
        if (track.youtubeVideoId && ytBridgeRef.current) {
          engine.pause();
          activeEngineRef.current = 'youtube';
          setIsOfflinePlayback(false);
          await ytBridgeRef.current.playVideo(track.youtubeVideoId, volume, playbackRate);
          if (playbackReqIdRef.current !== reqId) return;
          syncMediaSession();
          return;
        }

        // 4. Live Archive.org stream (direct on native Android APK, SSRF-protected proxy on web)
        if (track.remoteUrl) {
          ytBridgeRef.current?.stop();
          activeEngineRef.current = 'html5';
          const streamUrl = isCapacitorNative()
            ? track.remoteUrl
            : `/api/stream?url=${encodeURIComponent(track.remoteUrl)}`;
          await engine.loadSource(streamUrl, false);
          if (playbackReqIdRef.current !== reqId) return;
          setIsOfflinePlayback(false);
          applyDspChain();
          await engine.play();
          setIsBuffering(false);
          syncMediaSession();
          return;
        }

        // 5. Built-in studio showcase vocal tracks only (never used as fake fallback for failed online tracks)
        if (track.source === 'catalog') {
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
          if (playbackReqIdRef.current !== reqId) return;
          setIsOfflinePlayback(false);
          applyDspChain();
          await engine.play();
          setIsBuffering(false);
          syncMediaSession();
          return;
        }

        throw new Error('No playable audio stream found');
      } catch {
        if (playbackReqIdRef.current !== reqId) return;
        setIsPlaying(false);
        setIsBuffering(false);
        setPlaybackError(
          lang === 'ar'
            ? 'تعذر تشغيل المقطع الآن — اضغط إعادة أو اختر نسخة أخرى.'
            : 'Could not stream this track right now — tap Retry or try another source.'
        );
      }
    },
    [downloads, eqBands, eqEnabled, compressorEnabled, preampDb, playbackRate, volume, lang]
  );

  // Automatic fallback when a YouTube track blocks embedded playback (error 101 / 150)
  useEffect(() => {
    handleYtFallbackRef.current = (code: number) => {
      const tr = currentTrack;
      if (!tr || !tr.youtubeVideoId) return;
      const reqId = playbackReqIdRef.current;

      void (async () => {
        try {
          if (isCapacitorNative()) {
            let nativeAudio = await downloadYouTubeAudioOnNativePhone(tr.youtubeVideoId!);
            if (!nativeAudio) {
              const scFallbackId = await findMatchingSoundCloudTrackNative(tr.title, tr.artist);
              if (scFallbackId) {
                nativeAudio = await downloadSoundCloudAudioNative(scFallbackId);
              }
            }
            if (playbackReqIdRef.current !== reqId) return;
            if (nativeAudio && engineRef.current) {
              activeEngineRef.current = 'html5';
              const objUrl = URL.createObjectURL(nativeAudio.blob);
              await engineRef.current.loadSource(objUrl, true);
              if (playbackReqIdRef.current !== reqId) return;
              engineRef.current.setPlaybackRate(playbackRate);
              engineRef.current.setEqEnabled(eqEnabled);
              engineRef.current.setCompressorEnabled(compressorEnabled);
              engineRef.current.setPreampDb(preampDb);
              engineRef.current.applyEqualizerBands(eqBands);
              await engineRef.current.play();
              setPlaybackError(null);
              showToast(
                lang === 'ar'
                  ? 'تم التشغيل مباشرة على جهازك'
                  : 'Playing via direct native vocal audio stream'
              );
              return;
            }
          } else {
            const matchRes = await fetch(
              `/api/find-download?title=${encodeURIComponent(tr.title)}&artist=${encodeURIComponent(tr.artist)}`
            );
            if (playbackReqIdRef.current !== reqId) return;
            if (matchRes.ok) {
              const data = (await matchRes.json()) as { soundcloudTrackId?: string | null };
              if (data.soundcloudTrackId && engineRef.current) {
                activeEngineRef.current = 'html5';
                const scUrl = `/api/sc-audio/${encodeURIComponent(data.soundcloudTrackId)}`;
                await engineRef.current.loadSource(scUrl, false);
                if (playbackReqIdRef.current !== reqId) return;
                engineRef.current.setPlaybackRate(playbackRate);
                engineRef.current.setEqEnabled(eqEnabled);
                engineRef.current.setCompressorEnabled(compressorEnabled);
                engineRef.current.setPreampDb(preampDb);
                engineRef.current.applyEqualizerBands(eqBands);
                await engineRef.current.play();
                setPlaybackError(null);
                showToast(
                  lang === 'ar'
                    ? 'تم التبديل تلقائياً إلى مصدر صوت بديل'
                    : 'Switched automatically to a direct vocal stream'
                );
                return;
              }
            }
          }
        } catch {
          // fall through to clear error banner
        }

        if (playbackReqIdRef.current !== reqId) return;
        const embedBlocked = code === 101 || code === 150;
        setPlaybackError(
          embedBlocked
            ? lang === 'ar'
              ? 'صاحب الفيديو يمنع التشغيل الخارجي — جرّب نتيجة أخرى.'
              : 'Embedded playback is disabled by the uploader — try another vocal match.'
            : lang === 'ar'
            ? 'تعذر تشغيل المقطع — اضغط إعادة للمحاولة.'
            : 'YouTube stream failed — tap Retry or pick another match.'
        );
      })();
    };
  }, [currentTrack, playbackRate, eqEnabled, compressorEnabled, preampDb, eqBands, lang, showToast]);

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

  const handleSeek = useCallback((sec: number) => {
    const safeSec = Math.max(0, sec);
    if (activeEngineRef.current === 'youtube') {
      ytBridgeRef.current?.seek(safeSec);
    } else {
      engineRef.current?.seek(safeSec);
    }
    setCurrentTime(safeSec);
  }, []);

  const handleSkipBy = useCallback(
    (deltaSec: number) => {
      const effectiveDur = duration > 0 ? duration : currentTrack?.durationSec ?? 0;
      const target = Math.max(0, Math.min(effectiveDur || currentTime + deltaSec, currentTime + deltaSec));
      handleSeek(target);
    },
    [currentTime, duration, currentTrack?.durationSec, handleSeek]
  );

  const handleCycleAbLoop = useCallback(() => {
    if (loopA === null) {
      setLoopA(currentTime);
      setLoopB(null);
      showToast(
        lang === 'ar'
          ? 'تم تحديد نقطة البداية A — اضغط مجدداً لتحديد نقطة النهاية B'
          : 'Loop point A set — press again to mark point B'
      );
    } else if (loopB === null) {
      if (currentTime > loopA + 1) {
        setLoopB(currentTime);
        handleSeek(loopA);
        showToast(lang === 'ar' ? 'تم تفعيل التكرار الصوتي A-B' : 'A-B vocal loop active');
      } else {
        setLoopA(currentTime);
      }
    } else {
      setLoopA(null);
      setLoopB(null);
      showToast(lang === 'ar' ? 'تم إيقاف التكرار A-B' : 'A-B loop cleared');
    }
  }, [loopA, loopB, currentTime, handleSeek, lang, showToast]);

  const handleClearAbLoop = useCallback(() => {
    setLoopA(null);
    setLoopB(null);
  }, []);

  // Wire full OS / Bluetooth / Lock-Screen MediaSession Controls
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    ms.playbackState = isPlaying ? 'playing' : 'paused';

    const setSafe = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // unsupported action in this browser
      }
    };

    setSafe('play', () => {
      if (currentTrack && !isPlaying) handlePlayToggle(currentTrack);
    });
    setSafe('pause', () => {
      if (currentTrack && isPlaying) handlePlayToggle(currentTrack);
    });
    setSafe('previoustrack', handlePrev);
    setSafe('nexttrack', handleNext);
    setSafe('seekbackward', (details) => handleSkipBy(-(details.seekOffset ?? 10)));
    setSafe('seekforward', (details) => handleSkipBy(details.seekOffset ?? 10));
    setSafe('seekto', (details) => {
      if (typeof details.seekTime === 'number') handleSeek(details.seekTime);
    });

    return () => {
      setSafe('play', null);
      setSafe('pause', null);
      setSafe('previoustrack', null);
      setSafe('nexttrack', null);
      setSafe('seekbackward', null);
      setSafe('seekforward', null);
      setSafe('seekto', null);
    };
  }, [isPlaying, currentTrack, handlePlayToggle, handlePrev, handleNext, handleSkipBy, handleSeek]);

  // Pro Desktop Keyboard Shortcuts (Space = Play/Pause, ArrowLeft/Right = ±10s, M = Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable ||
        target?.getAttribute('role') === 'slider'
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (currentTrack) handlePlayToggle(currentTrack);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSkipBy(10);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSkipBy(-10);
      } else if (e.key === 'm' || e.key === 'M') {
        const nextVol = volume > 0 ? 0 : 0.85;
        setVolume(nextVol);
        engineRef.current?.setVolume(nextVol);
        ytBridgeRef.current?.setVolume(nextVol);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTrack, handlePlayToggle, handleSkipBy, volume]);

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
      const reqId = ++searchReqIdRef.current;
      setSearchLoading(true);
      setSearchLoadingMore(false);
      setSearchError(null);
      setSearchPage(1);

      try {
        const data = await searchUniversalVocalTracks({
          query: q,
          purity: p,
          extraBlockedTerms: blocked,
          page: 1,
        });
        if (searchReqIdRef.current !== reqId) return;
        setSearchResults(data.tracks);
        setBlockedTermsRemoved(data.blockedTermsRemoved);
        setCorrectedQuery(data.correctedQuery ?? null);
        setLiveSourceCount(data.liveSourceCount);
        setFilteredOutCount(data.filteredOutCount);
        setSearchPage(data.page ?? 1);
        setSearchHasMore(Boolean(data.hasMore));
      } catch {
        if (searchReqIdRef.current !== reqId) return;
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
            ? 'تعذر الاتصال بالإنترنت — يتم البحث في المكتبة المحفوظة.'
            : 'Live universal search offline — showing verified local vocal library results.'
        );
      } finally {
        if (searchReqIdRef.current === reqId) {
          setSearchLoading(false);
        }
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
      const data = await searchUniversalVocalTracks({
        query: trimmed,
        purity: searchPurity,
        extraBlockedTerms: customBlockedTerms,
        page: nextPage,
      });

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
      alsoExportFile = false,
      targetPlaylistId?: string | null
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

        // 1. Direct real SoundCloud vocal-only audio download (.m4a / .mp3) on both Web and Android APK
        if (track.soundcloudTrackId) {
          try {
            updateJob({ progress: 38 });
            if (isCapacitorNative()) {
              const nativeSc = await downloadSoundCloudAudioNative(track.soundcloudTrackId);
              if (nativeSc) {
                blob = nativeSc.blob;
                mimeType = nativeSc.mimeType;
              }
            } else {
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
            }
          } catch {
            blob = null;
          }
        }

        // 2. For YouTube results:
        //    - On Android APK: download directly via CapacitorHttp multi-client Innertube, then fall back to native SoundCloud mirror
        //    - On Web: try direct /api/yt-audio first, then locate an exact-match vocal-only SoundCloud copy via cleaned /api/find-download
        if (!blob && track.youtubeVideoId) {
          if (isCapacitorNative()) {
            updateJob({ progress: 36 });
            const nativeYt = await downloadYouTubeAudioOnNativePhone(track.youtubeVideoId);
            if (nativeYt) {
              blob = nativeYt.blob;
              mimeType = nativeYt.mimeType;
            } else {
              updateJob({ progress: 55 });
              const scMatchId = await findMatchingSoundCloudTrackNative(track.title, track.artist);
              if (scMatchId) {
                const nativeSc = await downloadSoundCloudAudioNative(scMatchId);
                if (nativeSc) {
                  blob = nativeSc.blob;
                  mimeType = nativeSc.mimeType;
                }
              }
            }
          } else {
            try {
              updateJob({ progress: 30 });
              const ytRes = await fetch(
                `/api/yt-audio/${encodeURIComponent(track.youtubeVideoId)}?download=1&filename=${encodeURIComponent(track.title)}`
              );
              if (ytRes.ok) {
                const fetched = await ytRes.blob();
                if (fetched.size > 10_000) {
                  blob = fetched;
                  mimeType = fetched.type || 'audio/mp4';
                }
              }
            } catch {
              blob = null;
            }

            if (!blob) {
              try {
                updateJob({ progress: 44 });
                const matchRes = await fetch(
                  `/api/find-download?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`
                );
                if (matchRes.ok) {
                  const matchData = (await matchRes.json()) as {
                    soundcloudTrackId?: string | null;
                  };
                  const scId = matchData.soundcloudTrackId;
                  if (scId) {
                    updateJob({ progress: 62 });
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
            }
          }

          // Never save a fake synthesized hum for a YouTube song — be transparent and keep playing live
          if (!blob) {
            clearJobAfter(100);
            showToast(
              lang === 'ar'
                ? 'هذا المقطع من يوتيوب محمي ضد التنزيل حالياً — جرّب نتيجة عليها علامة «تحميل مباشر» لحفظها على جهازك'
                : 'This YouTube track is protected from direct download — pick a Direct result to save offline'
            );
            return;
          }
        }

        // 3. Direct Archive.org download (CapacitorHttp direct on native Android, SSRF proxy on web)
        if (!blob && track.remoteUrl) {
          try {
            updateJob({ progress: 42 });
            if (isCapacitorNative()) {
              const direct = await fetchArchiveBlobDirect(track.remoteUrl);
              if (direct) {
                blob = direct;
                mimeType = direct.type || 'audio/mpeg';
              }
            } else {
              const res = await fetch(
                `/api/stream?url=${encodeURIComponent(track.remoteUrl)}&download=1&filename=${encodeURIComponent(track.title)}`
              );
              if (res.ok) {
                blob = await res.blob();
                mimeType = blob.type || 'audio/mpeg';
              }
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

        rememberTrackMeta(track);
        setDownloads((prev) => [
          savedRecord,
          ...prev.filter((item) => item.id !== savedRecord.id),
        ]);

        if (targetPlaylistId) {
          setPlaylists((prev) => {
            const next = prev.map((pl) => {
              if (pl.id !== targetPlaylistId) return pl;
              if (pl.trackIds.includes(track.id)) return pl;
              return { ...pl, trackIds: [...pl.trackIds, track.id] };
            });
            savePlaylists(next);
            return next;
          });
        }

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
              ? `تم حفظ "${track.title}" في التحميلات ومكتبتي وجاري تشغيله`
              : `تم حفظ "${track.title}" في التحميلات ومكتبتي`
            : autoPlayAfterSave
            ? `Saved "${track.title}" to Downloads & Library — now playing offline`
            : `Saved "${track.title}" to Downloads & Library for offline playback`
        );

        clearJobAfter(1200);
      } catch {
        updateJob({
          status: 'error',
          errorMessage: lang === 'ar' ? 'تعذر حفظ الملف' : 'Local save failed',
        });
        showToast(lang === 'ar' ? 'تعذر إكمال التحميل' : 'Could not complete download');
      }
    },
    [lang, showToast, loadAndPlayTrack, rememberTrackMeta]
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
            ? 'اختر مصدر «ساوند كلاود — تحميل مباشر» لتحميل عدة مقاطع معاً'
            : 'Filter by SoundCloud Direct Download to batch-save multiple tracks offline'
        );
        return;
      }
      showToast(
        lang === 'ar'
          ? `جاري تحميل ${capped.length} مقاطع إلى جهازك...`
          : `Saving ${capped.length} tracks to your device...`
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
    const knownTrack = allTracksMap.get(trackId);
    if (knownTrack) rememberTrackMeta(knownTrack);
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
    rememberTrackMeta(track);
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

  const handleToggleEqEnabled = (enabled: boolean) => {
    setEqEnabled(enabled);
    engineRef.current?.setEqEnabled(enabled);
  };

  const handleToggleCompressorEnabled = (enabled: boolean) => {
    setCompressorEnabled(enabled);
    engineRef.current?.setCompressorEnabled(enabled);
  };

  const handleChangePreampDb = (db: number) => {
    setPreampDb(db);
    engineRef.current?.setPreampDb(db);
  };

  const handleRemoveQueueTrack = (trackId: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== trackId));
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
    for (const tr of Object.values(savedTracksMeta)) map.set(tr.id, tr);
    for (const tr of VERIFIED_VOCAL_CATALOG) map.set(tr.id, tr);
    for (const tr of searchResults) map.set(tr.id, tr);
    for (const rec of downloads) map.set(rec.track.id, rec.track);
    return map;
  }, [savedTracksMeta, searchResults, downloads]);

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

      {/* Top Navigation Bar — Strict 3-Zone Contract with Safe-Area Status Bar Inset */}
      <header className="sticky top-0 z-30 pt-safe border-b border-[var(--nb-border)] bg-[var(--nb-canvas)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 md:h-16 max-w-[1380px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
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
                downloads={downloads}
                localImports={localImports}
                playlists={playlists}
                onCreatePlaylist={handleCreatePlaylist}
                onDeletePlaylist={handleDeletePlaylist}
                onTriggerLocalImport={() => fileInputRef.current?.click()}
                onOpenSettings={() => setSettingsOpen(true)}
                onExportDisk={handleExportDisk}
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
              isBuffering={isBuffering}
              isOfflinePlayback={isOfflinePlayback}
              playbackError={playbackError}
              currentTime={currentTime}
              duration={duration}
              bufferedRatio={bufferedRatio}
              volume={volume}
              playbackRate={playbackRate}
              repeatMode={repeatMode}
              shuffle={shuffle}
              sleepMinutesLeft={sleepMinutesLeft}
              loopA={loopA}
              loopB={loopB}
              eqPreset={eqPreset}
              eqBands={eqBands}
              eqEnabled={eqEnabled}
              compressorEnabled={compressorEnabled}
              preampDb={preampDb}
              isFavorite={Boolean(currentTrack && favorites.has(currentTrack.id))}
              isDownloaded={Boolean(currentTrack && downloadedIds.has(currentTrack.id))}
              getAudioBars={getAudioBars}
              onPlayPause={() => {
                if (currentTrack) handlePlayToggle(currentTrack);
              }}
              onRetryPlayback={() => {
                if (currentTrack) void loadAndPlayTrack(currentTrack);
              }}
              onNext={handleNext}
              onPrev={handlePrev}
              onSeek={handleSeek}
              onSkipBy={handleSkipBy}
              onCycleAbLoop={handleCycleAbLoop}
              onClearAbLoop={handleClearAbLoop}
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
              onToggleEqEnabled={handleToggleEqEnabled}
              onToggleCompressorEnabled={handleToggleCompressorEnabled}
              onChangePreampDb={handleChangePreampDb}
              onToggleFavorite={handleToggleFavorite}
              onRequestDownload={setDownloadModalTrack}
              onSelectQueueTrack={(tr) => void loadAndPlayTrack(tr)}
              onRemoveQueueTrack={handleRemoveQueueTrack}
              onSetSleepTimer={setSleepMinutesLeft}
            />

            {/* Quiet Settings & Theme Trigger below desktop studio console */}
            <div className="flex items-center justify-between px-1.5 text-xs text-[var(--nb-ink-muted)]">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1.5 hover:text-[var(--nb-ink)] transition-colors whitespace-nowrap"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>{t.settingsTitle}</span>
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

      {/* Mobile Docked Compact Now-Playing Bar (with hairline progress bar & quick next) */}
      {currentTrack && (isPlaying || hasStartedPlayback) && (
        <div className="lg:hidden fixed bottom-[calc(4.125rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-30">
          <div className="overflow-hidden rounded-2xl border border-[var(--nb-border-strong)] bg-[var(--nb-surface)]/95 backdrop-blur-md shadow-lg">
            {/* Live Hairline Progress Strip */}
            <div className="h-0.5 w-full bg-[var(--nb-surface-muted)]" dir="ltr">
              <div
                className="h-full bg-[var(--nb-accent)] transition-all duration-150"
                style={{
                  width: `${Math.min(
                    100,
                    (currentTime / Math.max(1, duration || currentTrack.durationSec)) * 100
                  )}%`,
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2.5 px-3 py-2">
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
                        · {lang === 'ar' ? 'محفوظ' : 'Offline'}
                      </span>
                    )}
                  </p>
                </div>
              </button>
              <div className="flex items-center gap-0.5 shrink-0">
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
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label={lang === 'ar' ? 'المقطع التالي' : 'Next track'}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                >
                  <SkipForward className="h-4 w-4" />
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
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (44px+ touch targets, safe-area aware) */}
      <nav
        aria-label={lang === 'ar' ? 'شريط التنقل السفلي' : 'Bottom navigation'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-safe border-t border-[var(--nb-border)] bg-[var(--nb-canvas)]/95 backdrop-blur-md"
      >
        <div className="grid h-15 grid-cols-4 items-center">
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
                <span className="relative inline-flex items-center justify-center">
                  {item.icon}
                  {item.id === 'downloads' && downloads.length > 0 && (
                    <span className="absolute -top-1.5 -end-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--nb-accent)] text-[10px] font-mono font-bold tabular-nums leading-4 text-white text-center">
                      {downloads.length}
                    </span>
                  )}
                </span>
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
            isBuffering={isBuffering}
            isOfflinePlayback={isOfflinePlayback}
            playbackError={playbackError}
            currentTime={currentTime}
            duration={duration}
            bufferedRatio={bufferedRatio}
            volume={volume}
            playbackRate={playbackRate}
            repeatMode={repeatMode}
            shuffle={shuffle}
            sleepMinutesLeft={sleepMinutesLeft}
            loopA={loopA}
            loopB={loopB}
            eqPreset={eqPreset}
            eqBands={eqBands}
            eqEnabled={eqEnabled}
            compressorEnabled={compressorEnabled}
            preampDb={preampDb}
            isFavorite={Boolean(currentTrack && favorites.has(currentTrack.id))}
            isDownloaded={Boolean(currentTrack && downloadedIds.has(currentTrack.id))}
            getAudioBars={getAudioBars}
            onPlayPause={() => {
              if (currentTrack) handlePlayToggle(currentTrack);
            }}
            onRetryPlayback={() => {
              if (currentTrack) void loadAndPlayTrack(currentTrack);
            }}
            onNext={handleNext}
            onPrev={handlePrev}
            onSeek={handleSeek}
            onSkipBy={handleSkipBy}
            onCycleAbLoop={handleCycleAbLoop}
            onClearAbLoop={handleClearAbLoop}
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
            onToggleEqEnabled={handleToggleEqEnabled}
            onToggleCompressorEnabled={handleToggleCompressorEnabled}
            onChangePreampDb={handleChangePreampDb}
            onToggleFavorite={handleToggleFavorite}
            onRequestDownload={setDownloadModalTrack}
            onSelectQueueTrack={(tr) => void loadAndPlayTrack(tr)}
            onRemoveQueueTrack={handleRemoveQueueTrack}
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
        playlists={playlists}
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

      {/* Settings Modal */}
      <SettingsApkModal
        open={settingsOpen}
        lang={lang}
        theme={theme}
        eqEnabled={eqEnabled}
        compressorEnabled={compressorEnabled}
        onClose={() => setSettingsOpen(false)}
        onChangeTheme={setTheme}
        onChangeLang={setLang}
        onToggleEqEnabled={handleToggleEqEnabled}
        onToggleCompressorEnabled={handleToggleCompressorEnabled}
      />

      {/* Live Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 start-4 end-4 sm:end-auto sm:max-w-md z-50 rounded-xl bg-[var(--nb-ink)] text-[var(--nb-canvas)] border border-[var(--nb-border-strong)] px-4 py-3 text-xs font-medium shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
