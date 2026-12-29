export type VocalPurityLevel = 'pure-vocal' | 'vocal-chorus' | 'spoken-poetry';

export type TrackCategory =
  | 'nasheed'
  | 'acapella'
  | 'ramadan'
  | 'poetry'
  | 'spiritual'
  | 'local';

export type TrackSource = 'catalog' | 'youtube' | 'soundcloud' | 'archive' | 'local';

export type DownloadFormat = 'mp3-320' | 'mp3-128' | 'wav-pure';

export type RepeatMode = 'off' | 'all' | 'one';

export type AppLanguage = 'ar' | 'en';

export type NavTab = 'discover' | 'search' | 'downloads' | 'library';

export interface VocalSynthProfile {
  /** Base maqam/scale frequencies in Hz for calm human vocal-formant harmony */
  notes: number[];
  /** Tempo in beats per minute */
  bpm: number;
  /** Vowel timbre profile: 'ah' | 'oh' | 'oo' | 'mm' */
  vowel: 'ah' | 'oh' | 'oo' | 'mm';
  /** Number of vocal choir layers (1 = solo, 2-3 = acapella chorus) */
  layers: number;
}

export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface VocalTrack {
  id: string;
  title: string;
  titleEn?: string;
  artist: string;
  artistEn?: string;
  album: string;
  durationSec: number;
  purity: VocalPurityLevel;
  category: TrackCategory;
  source: TrackSource;
  coverUrl: string;
  /** Live remote stream URL (Archive.org) proxied via /api/stream, if available */
  remoteUrl?: string;
  /** YouTube 11-char videoId for live vocal-only playback via YouTube IFrame API */
  youtubeVideoId?: string;
  /** SoundCloud numeric track ID for real direct .m4a audio streaming & local download */
  soundcloudTrackId?: string;
  /** Deterministic vocal-formant audio profile for instant offline synthesis fallback */
  synthProfile?: VocalSynthProfile;
  bitrateKbps: number;
  sizeBytes?: number;
  language: 'ar' | 'en';
  verifiedReason: string;
  lyrics?: LyricLine[];
}

export type DurationBucket = 'all' | 'short' | 'medium' | 'long';
export type SearchSourceFilter =
  | 'all'
  | 'soundcloud'
  | 'youtube'
  | 'catalog'
  | 'archive'
  | 'offline-only';
export type SearchSortOption =
  | 'relevance'
  | 'duration-asc'
  | 'duration-desc'
  | 'bitrate-desc'
  | 'offline-first';

export interface DownloadedTrackRecord {
  id: string;
  track: VocalTrack;
  format: DownloadFormat;
  sizeBytes: number;
  mimeType: string;
  downloadedAt: number;
  /** Saved URI in Capacitor Android Filesystem if running on native APK */
  nativeUri?: string;
  /** Relative path inside Directory.Documents for Capacitor Filesystem read/delete */
  nativeRelativePath?: string;
  isLocalImport?: boolean;
}

export interface StorageEnvironmentInfo {
  platform: 'android' | 'ios' | 'web';
  isNative: boolean;
  directoryPath: string;
  permissionState: 'granted' | 'prompt' | 'denied' | 'web-indexeddb';
  usedBytes: number;
  quotaBytes: number | null;
  nativeFileCount: number;
}

export interface ActiveDownloadJob {
  trackId: string;
  title: string;
  artist: string;
  format: DownloadFormat;
  progress: number; // 0 to 100
  status: 'queued' | 'downloading' | 'saving' | 'done' | 'error';
  errorMessage?: string;
}

export interface UserPlaylist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
}

export interface EqualizerBand {
  frequency: number;
  label: string;
  gainDb: number; // -12 to +12
}

export type EqualizerPresetId =
  | 'vocal-clarity'
  | 'studio-hall'
  | 'warm-acapella'
  | 'spoken-word'
  | 'flat'
  | 'custom';

export interface SearchResponsePayload {
  tracks: VocalTrack[];
  sanitizedQuery: string;
  correctedQuery?: string | null;
  blockedTermsRemoved: string[];
  liveSourceCount: number;
  filteredOutCount: number;
  page?: number;
  hasMore?: boolean;
}
