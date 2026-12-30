import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import type {
  DownloadedTrackRecord,
  StorageEnvironmentInfo,
  UserPlaylist,
  VocalPurityLevel,
  VocalTrack,
} from '../types/audio';
import { sanitizeFilename } from '../utils/vocalFilter';

const DB_NAME = 'sada_safi_offline_db';
const DB_VERSION = 1;
const STORE_BLOBS = 'audio_blobs';
const STORE_RECORDS = 'download_records';

const LS_FAVORITES = 'sada_safi_favorites_v1';
const LS_PLAYLISTS = 'sada_safi_playlists_v1';
const LS_CUSTOM_BLOCKED = 'sada_safi_custom_blocked_v1';
const LS_TRACK_META = 'sada_safi_track_meta_v1';

const CAPACITOR_ROOT_DIR = 'Nabra';

function getPuritySubfolder(purity: VocalPurityLevel, isLocalImport?: boolean): string {
  if (isLocalImport) return 'Imported';
  switch (purity) {
    case 'pure-vocal':
      return 'PureVocal';
    case 'vocal-chorus':
      return 'Acapella';
    case 'spoken-poetry':
      return 'Poetry';
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        db.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function requestNativeStoragePermission(): Promise<'granted' | 'denied' | 'web-indexeddb'> {
  if (!isCapacitorNative()) return 'web-indexeddb';
  try {
    const status = await Filesystem.requestPermissions();
    return status.publicStorage === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/**
 * Inspects Capacitor Filesystem (on Android/iOS APK) or browser StorageManager quota (on Web)
 * to provide real local device storage telemetry.
 */
export async function getStorageEnvironmentInfo(
  records: DownloadedTrackRecord[]
): Promise<StorageEnvironmentInfo> {
  const native = isCapacitorNative();
  const rawPlatform = native ? Capacitor.getPlatform() : 'web';
  const platform: StorageEnvironmentInfo['platform'] =
    rawPlatform === 'android' || rawPlatform === 'ios' ? rawPlatform : 'web';

  const usedBytes = records.reduce((sum, r) => sum + (r.sizeBytes || 0), 0);

  if (native) {
    let permissionState: StorageEnvironmentInfo['permissionState'] = 'prompt';
    let nativeFileCount = 0;
    try {
      const perm = await Filesystem.checkPermissions();
      permissionState =
        perm.publicStorage === 'granted'
          ? 'granted'
          : perm.publicStorage === 'denied'
          ? 'denied'
          : 'prompt';
      const subdirs = ['PureVocal', 'Acapella', 'Poetry', 'Imported'];
      for (const sub of subdirs) {
        try {
          const listing = await Filesystem.readdir({
            path: `${CAPACITOR_ROOT_DIR}/${sub}`,
            directory: Directory.Documents,
          });
          nativeFileCount += listing.files.filter((f) => f.type === 'file').length;
        } catch {
          // subfolder not created yet
        }
      }
    } catch {
      // ignore native probe failure
    }

    return {
      platform,
      isNative: true,
      directoryPath: `Documents/${CAPACITOR_ROOT_DIR}/`,
      permissionState,
      usedBytes,
      quotaBytes: null,
      nativeFileCount,
    };
  }

  let quotaBytes: number | null = null;
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      if (typeof est.quota === 'number' && est.quota > 0) {
        quotaBytes = est.quota;
      }
    }
  } catch {
    // ignore storage estimate restriction
  }

  return {
    platform: 'web',
    isNative: false,
    directoryPath: 'Nabra / Offline Library',
    permissionState: 'web-indexeddb',
    usedBytes,
    quotaBytes,
    nativeFileCount: records.length,
  };
}

/**
 * Persists a downloaded or imported vocal track blob into IndexedDB,
 * and on Android/iOS Capacitor APK writes the file natively into Documents/SadaSafi/<Purity>/
 * via @capacitor/filesystem.
 */
export async function saveOfflineTrack(
  record: DownloadedTrackRecord,
  blob: Blob
): Promise<DownloadedTrackRecord> {
  let nativeUri = record.nativeUri;
  let nativeRelativePath = record.nativeRelativePath;

  const subfolder = getPuritySubfolder(record.track.purity, record.isLocalImport);
  const ext = record.mimeType.includes('wav')
    ? 'wav'
    : record.mimeType.includes('mp4') || record.mimeType.includes('m4a')
    ? 'm4a'
    : record.mimeType.includes('ogg')
    ? 'ogg'
    : 'mp3';
  const safeName = sanitizeFilename(`${record.track.title}_${record.track.artist}`, ext);
  const targetRelPath = `${CAPACITOR_ROOT_DIR}/${subfolder}/${safeName}`;

  if (isCapacitorNative()) {
    try {
      const perm = await Filesystem.checkPermissions();
      if (perm.publicStorage !== 'granted') {
        await Filesystem.requestPermissions();
      }
      const base64Data = await blobToBase64(blob);
      const written = await Filesystem.writeFile({
        path: targetRelPath,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
      nativeUri = written.uri;
      nativeRelativePath = targetRelPath;
    } catch {
      // Fallback safely to IndexedDB if Android storage permission is denied
    }
  } else {
    nativeRelativePath = targetRelPath;
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        await navigator.storage.persist();
      }
    } catch {
      // ignore if browser blocks persist prompt
    }
  }

  const finalRecord: DownloadedTrackRecord = {
    ...record,
    sizeBytes: blob.size,
    nativeUri,
    nativeRelativePath,
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_BLOBS, STORE_RECORDS], 'readwrite');
    tx.objectStore(STORE_BLOBS).put(blob, record.id);
    tx.objectStore(STORE_RECORDS).put(finalRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();

  return finalRecord;
}

export async function listOfflineTracks(): Promise<DownloadedTrackRecord[]> {
  try {
    const db = await openDb();
    const records = await new Promise<DownloadedTrackRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDS, 'readonly');
      const req = tx.objectStore(STORE_RECORDS).getAll();
      req.onsuccess = () => resolve((req.result as DownloadedTrackRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return records.sort((a, b) => b.downloadedAt - a.downloadedAt);
  } catch {
    return [];
  }
}

/**
 * Retrieves an offline track Blob from IndexedDB, falling back to Capacitor Filesystem.readFile
 * on Android/iOS APK if the local cache was cleared.
 */
export async function getOfflineAudioBlob(
  trackId: string,
  record?: DownloadedTrackRecord
): Promise<Blob | null> {
  try {
    const db = await openDb();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(trackId);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (blob) return blob;
  } catch {
    // try native fallback below
  }

  if (isCapacitorNative() && record?.nativeRelativePath) {
    try {
      const fileData = await Filesystem.readFile({
        path: record.nativeRelativePath,
        directory: Directory.Documents,
      });
      if (typeof fileData.data === 'string') {
        return base64ToBlob(fileData.data, record.mimeType || 'audio/wav');
      }
      if (fileData.data instanceof Blob) {
        return fileData.data;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function deleteOfflineTrack(
  trackId: string,
  nativeRelativePath?: string
): Promise<void> {
  if (isCapacitorNative() && nativeRelativePath) {
    try {
      await Filesystem.deleteFile({
        path: nativeRelativePath,
        directory: Directory.Documents,
      });
    } catch {
      // ignore if file already removed on disk
    }
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_BLOBS, STORE_RECORDS], 'readwrite');
      tx.objectStore(STORE_BLOBS).delete(trackId);
      tx.objectStore(STORE_RECORDS).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore storage errors
  }
}

export async function clearAllOfflineTracks(records: DownloadedTrackRecord[]): Promise<void> {
  if (isCapacitorNative()) {
    for (const rec of records) {
      if (rec.nativeRelativePath) {
        try {
          await Filesystem.deleteFile({
            path: rec.nativeRelativePath,
            directory: Directory.Documents,
          });
        } catch {
          // ignore
        }
      }
    }
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_BLOBS, STORE_RECORDS], 'readwrite');
      tx.objectStore(STORE_BLOBS).clear();
      tx.objectStore(STORE_RECORDS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

/**
 * Triggers a real local file export on Web browsers (downloads the actual audio file to disk).
 */
export async function exportBlobToDeviceDisk(
  trackId: string,
  title: string,
  mimeType: string,
  record?: DownloadedTrackRecord
): Promise<boolean> {
  const blob = await getOfflineAudioBlob(trackId, record);
  if (!blob) return false;

  const ext = mimeType.includes('wav')
    ? 'wav'
    : mimeType.includes('mp4') || mimeType.includes('m4a')
    ? 'm4a'
    : mimeType.includes('ogg')
    ? 'ogg'
    : 'mp3';
  const filename = sanitizeFilename(title, ext);

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

export function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(LS_FAVORITES);
    return raw ? (JSON.parse(raw) as string[]) : ['v-01', 'v-02'];
  } catch {
    return ['v-01', 'v-02'];
  }
}

export function saveFavorites(ids: string[]): void {
  try {
    localStorage.setItem(LS_FAVORITES, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function loadPlaylists(): UserPlaylist[] {
  try {
    const raw = localStorage.getItem(LS_PLAYLISTS);
    if (raw) return JSON.parse(raw) as UserPlaylist[];
  } catch {
    // fall through
  }
  return [
    {
      id: 'pl-morning',
      name: 'صباحيات بدون موسيقى',
      trackIds: ['v-01', 'v-04', 'v-08'],
      createdAt: Date.now() - 86400000,
    },
    {
      id: 'pl-focus',
      name: 'أكابيلا للتركيز والهدوء',
      trackIds: ['v-02', 'v-07', 'v-09'],
      createdAt: Date.now() - 43200000,
    },
  ];
}

export function savePlaylists(playlists: UserPlaylist[]): void {
  try {
    localStorage.setItem(LS_PLAYLISTS, JSON.stringify(playlists));
  } catch {
    // ignore
  }
}

export function loadCustomBlockedTerms(): string[] {
  try {
    const raw = localStorage.getItem(LS_CUSTOM_BLOCKED);
    if (raw) return JSON.parse(raw) as string[];
  } catch {
    // fall through
  }
  return ['beatbox', 'دف'];
}

export function saveCustomBlockedTerms(terms: string[]): void {
  try {
    localStorage.setItem(LS_CUSTOM_BLOCKED, JSON.stringify(terms));
  } catch {
    // ignore
  }
}

export function loadSavedTracksMeta(): Record<string, VocalTrack> {
  try {
    const raw = localStorage.getItem(LS_TRACK_META);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, VocalTrack>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore corrupted cache
  }
  return {};
}

export function saveTracksMeta(map: Record<string, VocalTrack>): void {
  try {
    const entries = Object.entries(map).slice(-150);
    localStorage.setItem(LS_TRACK_META, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota errors
  }
}
