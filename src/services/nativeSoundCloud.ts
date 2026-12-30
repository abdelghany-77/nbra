import { CapacitorHttp } from '@capacitor/core';
import {
  COVER_ACAPELLA,
  COVER_DAWN,
  COVER_POETRY,
  COVER_RAMADAN,
} from '../data/catalog';
import type { VocalPurityLevel, VocalTrack } from '../types/audio';
import {
  buildUniversalVocalSearchTerm,
  doesTrackMatchRequestedSong,
  evaluateVocalPurity,
  extractCleanSongSearchCandidates,
  scoreTrackRelevance,
} from '../utils/vocalFilter';
import { isCapacitorNative } from './localStorageDb';

const SOUNDCLOUD_TRACK_ID_RE = /^\d{4,15}$/;
const ALLOWED_SC_MEDIA_HOST = /^(?:[a-z0-9-]+\.)*(?:soundcloud\.cloud|sndcdn\.com)$/i;
const MAX_DOWNLOAD_BYTES = 24 * 1024 * 1024;
const MAX_HLS_SEGMENTS = 65;
const BROWSER_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';

interface SoundCloudTrackItem {
  id?: number;
  title?: string;
  duration?: number;
  artwork_url?: string | null;
  user?: { username?: string; avatar_url?: string | null };
  tag_list?: string;
  description?: string;
  track_authorization?: string;
  media?: {
    transcodings?: Array<{
      url?: string;
      format?: { protocol?: string; mime_type?: string };
    }>;
  };
}

let cachedNativeScClientId: { id: string; fetchedAt: number } | null = null;

function safeParseJson<T>(data: unknown): T | null {
  if (data === null || data === undefined) return null;
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as T;
    } catch {
      return null;
    }
  }
  if (typeof data === 'object') return data as T;
  return null;
}

function isSafeSoundCloudMediaUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_SC_MEDIA_HOST.test(parsed.hostname)) return null;
    if (parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function stripNoMusicSuffix(text: string): string {
  return text
    .replace(
      /\s*(?:بدون\s*موسيق[ىي]|بلا\s*موسيق[ىي]|من\s*غير\s*موسيق[ىي]|صوت\s*فقط|نسخ[ةه]\s*صوتي[ةه]|أ?كابيلا|vocals?\s+only\s+without\s+music|without\s+music|no\s+music|vocals?\s+only|acapella)\s*/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export async function getNativeSoundCloudClientId(): Promise<string | null> {
  if (!isCapacitorNative()) return null;
  if (cachedNativeScClientId && Date.now() - cachedNativeScClientId.fetchedAt < 6 * 3600 * 1000) {
    return cachedNativeScClientId.id;
  }

  try {
    const homeRes = await CapacitorHttp.get({
      url: 'https://soundcloud.com',
      headers: { 'User-Agent': BROWSER_UA },
    });
    if (homeRes.status < 200 || homeRes.status >= 300 || typeof homeRes.data !== 'string') {
      return null;
    }

    const scripts = [...homeRes.data.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"']+\.js/g)].map(
      (m) => m[0]
    );
    for (const sUrl of scripts.slice(-5)) {
      const jsRes = await CapacitorHttp.get({
        url: sUrl,
        headers: { 'User-Agent': BROWSER_UA },
      });
      if (jsRes.status < 200 || jsRes.status >= 300 || typeof jsRes.data !== 'string') continue;
      const match = jsRes.data.match(/client_id:"([a-zA-Z0-9]{20,40})"/);
      if (match?.[1]) {
        cachedNativeScClientId = { id: match[1], fetchedAt: Date.now() };
        return match[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Native Android/iOS SoundCloud vocal-only search via CapacitorHttp (no Express server needed).
 */
export async function searchSoundCloudNative(
  universalQuery: string,
  purityFilter: VocalPurityLevel | 'all',
  extraBlockedTerms: string[] = [],
  page = 1
): Promise<{ tracks: VocalTrack[]; filteredOutCount: number }> {
  const clientId = await getNativeSoundCloudClientId();
  if (!clientId) return { tracks: [], filteredOutCount: 0 };

  const offset = Math.max(0, (page - 1) * 30);

  const queryOne = async (q: string, qOffset = offset): Promise<SoundCloudTrackItem[]> => {
    try {
      const res = await CapacitorHttp.get({
        url: `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&limit=35&offset=${qOffset}&client_id=${encodeURIComponent(clientId)}`,
        headers: { 'User-Agent': BROWSER_UA },
      });
      if (res.status < 200 || res.status >= 300) return [];
      const json = safeParseJson<{ collection?: SoundCloudTrackItem[] }>(res.data);
      return json?.collection ?? [];
    } catch {
      return [];
    }
  };

  const coreQuery = stripNoMusicSuffix(universalQuery);
  const isArabicQuery = /[\u0600-\u06FF]/.test(universalQuery);

  const scRequests: Array<{ q: string; qOffset: number }> = coreQuery
    ? isArabicQuery
      ? page === 1
        ? [
            { q: universalQuery, qOffset: 0 },
            { q: `${coreQuery} بدون موسيقي`, qOffset: 0 },
            { q: `${coreQuery} صوت فقط`, qOffset: 0 },
          ]
        : [
            { q: `${coreQuery} اكابيلا`, qOffset: 0 },
            { q: `${coreQuery} vocals only`, qOffset: 0 },
            { q: universalQuery, qOffset: offset },
          ]
      : page === 1
      ? [
          { q: universalQuery, qOffset: 0 },
          { q: `${coreQuery} vocals only`, qOffset: 0 },
          { q: `${coreQuery} acapella`, qOffset: 0 },
        ]
      : [
          { q: `${coreQuery} no music`, qOffset: 0 },
          { q: universalQuery, qOffset: offset },
        ]
    : [{ q: universalQuery, qOffset: offset }];

  const batchResults = await Promise.all(scRequests.map((r) => queryOne(r.q, r.qOffset)));
  const seenRaw = new Set<number>();
  const rawItems: SoundCloudTrackItem[] = [];
  for (const list of batchResults) {
    for (const item of list) {
      if (item.id && !seenRaw.has(item.id)) {
        seenRaw.add(item.id);
        rawItems.push(item);
      }
    }
  }

  const coverPool = [COVER_DAWN, COVER_ACAPELLA, COVER_RAMADAN, COVER_POETRY];
  const scored: Array<{ track: VocalTrack; score: number }> = [];
  let filteredOutCount = 0;

  for (const item of rawItems) {
    if (!item.id || !item.title) continue;
    const hasHlsMp4 = item.media?.transcodings?.some(
      (t) => t.format?.protocol === 'hls' && t.format?.mime_type?.includes('mp4')
    );
    const hasProgressive = item.media?.transcodings?.some(
      (t) => t.format?.protocol === 'progressive'
    );
    if (!hasHlsMp4 && !hasProgressive) continue;

    const durSec = Math.round((item.duration ?? 180000) / 1000);
    if (durSec < 20 || durSec > 2100) continue;

    const verdict = evaluateVocalPurity(
      {
        title: item.title,
        artist: item.user?.username ?? '',
        description: (item.description ?? '').slice(0, 160),
        tags: item.tag_list ? item.tag_list.split(/\s+/).slice(0, 8) : [],
      },
      extraBlockedTerms
    );

    if (!verdict.allowed) {
      filteredOutCount += 1;
      continue;
    }
    if (purityFilter !== 'all' && verdict.purity !== purityFilter) continue;

    const rel = coreQuery
      ? scoreTrackRelevance(coreQuery, item.title, item.user?.username ?? '')
      : { matched: 1, total: 1, ratio: 1 };
    if (coreQuery && rel.matched === 0) continue;

    const isArabic = /[\u0600-\u06FF]/.test(item.title);
    const rawArt = item.artwork_url || item.user?.avatar_url || '';
    const coverUrl = rawArt
      ? rawArt.replace('-large.', '-t300x300.')
      : coverPool[scored.length % coverPool.length];

    scored.push({
      score: rel.matched * 10 + rel.ratio * 5,
      track: {
        id: `sc-${item.id}`,
        title: item.title.slice(0, 100),
        artist: (item.user?.username || 'SoundCloud Vocal').slice(0, 60),
        album: 'SoundCloud Direct Vocal',
        durationSec: durSec,
        purity: verdict.purity,
        category:
          verdict.purity === 'spoken-poetry'
            ? 'poetry'
            : verdict.purity === 'vocal-chorus'
            ? 'acapella'
            : 'nasheed',
        source: 'soundcloud',
        coverUrl,
        soundcloudTrackId: String(item.id),
        bitrateKbps: 128,
        language: isArabic ? 'ar' : 'en',
        verifiedReason: isArabic
          ? 'صوت مباشر للتحميل والتشغيل أوفلاين بدون موسيقى'
          : 'Direct downloadable offline vocal-only audio',
      },
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    tracks: scored.slice(0, 35).map((entry) => entry.track),
    filteredOutCount,
  };
}

/**
 * Downloads a playable/savable SoundCloud audio Blob (.mp3 or assembled AAC .m4a)
 * directly on native Android/iOS via CapacitorHttp.
 */
export async function downloadSoundCloudAudioNative(
  trackId: string
): Promise<{ blob: Blob; mimeType: string } | null> {
  if (!isCapacitorNative() || !SOUNDCLOUD_TRACK_ID_RE.test(trackId)) return null;
  const clientId = await getNativeSoundCloudClientId();
  if (!clientId) return null;

  try {
    const trackRes = await CapacitorHttp.get({
      url: `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(trackId)}?client_id=${encodeURIComponent(clientId)}`,
      headers: { 'User-Agent': BROWSER_UA },
    });
    if (trackRes.status < 200 || trackRes.status >= 300) return null;

    const track = safeParseJson<SoundCloudTrackItem>(trackRes.data);
    if (!track) return null;

    const transcodings = track.media?.transcodings ?? [];
    const authSuffix = track.track_authorization
      ? `&track_authorization=${encodeURIComponent(track.track_authorization)}`
      : '';

    // 1. Prefer direct progressive MP3
    const progressive = transcodings.find((t) => t.format?.protocol === 'progressive' && t.url);
    if (progressive?.url) {
      const infoRes = await CapacitorHttp.get({
        url: `${progressive.url}?client_id=${encodeURIComponent(clientId)}${authSuffix}`,
        headers: { 'User-Agent': BROWSER_UA },
      });
      if (infoRes.status >= 200 && infoRes.status < 300) {
        const info = safeParseJson<{ url?: string }>(infoRes.data);
        const safeMedia = info?.url ? isSafeSoundCloudMediaUrl(info.url) : null;
        if (safeMedia) {
          const audioRes = await CapacitorHttp.get({
            url: safeMedia.toString(),
            responseType: 'blob',
          });
          if (audioRes.status >= 200 && audioRes.status < 300 && typeof audioRes.data === 'string') {
            const bytes = base64ToUint8Array(audioRes.data);
            if (bytes.byteLength >= 8_000 && bytes.byteLength <= MAX_DOWNLOAD_BYTES) {
              return { blob: new Blob([bytes], { type: 'audio/mpeg' }), mimeType: 'audio/mpeg' };
            }
          }
        }
      }
    }

    // 2. Assemble AAC fMP4 HLS stream (init.mp4 + .m4s segments -> standard playable audio/mp4)
    const hlsMp4 = transcodings.find(
      (t) => t.format?.protocol === 'hls' && t.format?.mime_type?.includes('mp4') && t.url
    );
    if (!hlsMp4?.url) return null;

    const m3u8InfoRes = await CapacitorHttp.get({
      url: `${hlsMp4.url}?client_id=${encodeURIComponent(clientId)}${authSuffix}`,
      headers: { 'User-Agent': BROWSER_UA },
    });
    if (m3u8InfoRes.status < 200 || m3u8InfoRes.status >= 300) return null;
    const m3u8Info = safeParseJson<{ url?: string }>(m3u8InfoRes.data);
    const safePlaylistUrl = m3u8Info?.url ? isSafeSoundCloudMediaUrl(m3u8Info.url) : null;
    if (!safePlaylistUrl) return null;

    const m3u8Res = await CapacitorHttp.get({ url: safePlaylistUrl.toString() });
    if (m3u8Res.status < 200 || m3u8Res.status >= 300 || typeof m3u8Res.data !== 'string') {
      return null;
    }

    const m3u8Text = m3u8Res.data;
    const initMatch = m3u8Text.match(/#EXT-X-MAP:URI="([^"]+)"/);
    const segmentUrls: URL[] = [];

    if (initMatch?.[1]) {
      const resolvedInit = new URL(initMatch[1], safePlaylistUrl).toString();
      const safeInit = isSafeSoundCloudMediaUrl(resolvedInit);
      if (safeInit) segmentUrls.push(safeInit);
    }

    for (const line of m3u8Text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const resolvedSeg = new URL(trimmed, safePlaylistUrl).toString();
      const safeSeg = isSafeSoundCloudMediaUrl(resolvedSeg);
      if (safeSeg) {
        segmentUrls.push(safeSeg);
        if (segmentUrls.length >= MAX_HLS_SEGMENTS) break;
      }
    }

    if (segmentUrls.length === 0) return null;

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    for (let i = 0; i < segmentUrls.length; i += 4) {
      const batch = segmentUrls.slice(i, i + 4);
      const batchBytes = await Promise.all(
        batch.map(async (u) => {
          const segRes = await CapacitorHttp.get({
            url: u.toString(),
            responseType: 'blob',
          });
          if (segRes.status < 200 || segRes.status >= 300 || typeof segRes.data !== 'string') {
            throw new Error('Segment failed');
          }
          return base64ToUint8Array(segRes.data);
        })
      );
      for (const b of batchBytes) {
        totalBytes += b.byteLength;
        if (totalBytes > MAX_DOWNLOAD_BYTES) {
          const combined = concatUint8Arrays(chunks);
          return { blob: new Blob([combined], { type: 'audio/mp4' }), mimeType: 'audio/mp4' };
        }
        chunks.push(b);
      }
    }

    const combined = concatUint8Arrays(chunks);
    if (combined.byteLength < 8_000) return null;
    return {
      blob: new Blob([combined], { type: 'audio/mp4' }),
      mimeType: 'audio/mp4',
    };
  } catch {
    return null;
  }
}

/**
 * Fallback helper on native Android/iOS to find a matching SoundCloud vocal-only copy
 * when a YouTube track refuses direct extraction.
 */
export async function findMatchingSoundCloudTrackNative(
  title: string,
  artist = ''
): Promise<string | null> {
  if (!isCapacitorNative()) return null;
  const candidates = extractCleanSongSearchCandidates(title, artist);
  const queries = (candidates.length > 0 ? candidates : [title]).slice(0, 2);

  const lists = await Promise.all(
    queries.map((q) => searchSoundCloudNative(buildUniversalVocalSearchTerm(q, 'all'), 'all'))
  );

  for (const list of lists) {
    for (const tr of list.tracks) {
      if (tr.soundcloudTrackId && doesTrackMatchRequestedSong(title, tr.title, tr.artist)) {
        return tr.soundcloudTrackId;
      }
    }
  }
  return null;
}
