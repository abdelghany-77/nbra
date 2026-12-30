import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  buildStrictVocalQuery,
  buildUniversalVocalSearchTerm,
  detectBlockedMusicalTerms,
  doesTrackMatchRequestedSong,
  evaluateVocalPurity,
  extractCleanSongSearchCandidates,
  filterVocalTracks,
  sanitizeFilename,
  scoreTrackRelevance,
} from './src/utils/vocalFilter';
import {
  COVER_ACAPELLA,
  COVER_DAWN,
  COVER_POETRY,
  COVER_RAMADAN,
  VERIFIED_VOCAL_CATALOG,
} from './src/data/catalog';
import type { VocalPurityLevel, VocalTrack } from './src/types/audio';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_ARCHIVE_HOST = /^(?:archive\.org|[a-z0-9-]+\.(?:us|ca|eu)?\.?archive\.org)$/i;
const ALLOWED_SC_MEDIA_HOST = /^(?:[a-z0-9-]+\.)*(?:soundcloud\.cloud|sndcdn\.com)$/i;
const ALLOWED_YT_MEDIA_HOST = /^[a-z0-9-]+\.googlevideo\.com$/i;
const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const SOUNDCLOUD_TRACK_ID_RE = /^\d{4,15}$/;
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024; // 25 MB safety cap
const MAX_HLS_SEGMENTS = 65;

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

function isSafeArchiveAudioUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_ARCHIVE_HOST.test(parsed.hostname)) return null;
    if (parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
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

function buildSafeContentDisposition(rawName: string, ext: string, fallbackId: string): string {
  const utf8Name = sanitizeFilename(rawName, ext);
  const asciiFallback = sanitizeFilename(
    rawName.replace(/[^\x20-\x7E]/g, '').trim() || fallbackId,
    ext
  ).replace(/["\\]/g, '');
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`;
}

function parseDurationText(text: string): number {
  const parts = text
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 180;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 180;
}

/* ============================================================================
 * 1. YOUTUBE LIVE UNIVERSAL VOCAL-ONLY SEARCH + SMART SPELLCHECK
 * ==========================================================================*/
interface YouTubeSearchResult {
  tracks: VocalTrack[];
  correctedQuery: string | null;
  filteredOutCount: number;
}

function collectYouTubeVideoRenderers(node: unknown, out: Record<string, unknown>[]): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectYouTubeVideoRenderers(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    out.push(obj.videoRenderer as Record<string, unknown>);
    return;
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      collectYouTubeVideoRenderers(val, out);
    }
  }
}

function extractYouTubeSpellCorrection(html: string): string | null {
  const match = html.match(/"correctedQuery":\{"runs":(\[[^\]]+\])\}/);
  if (!match) return null;
  try {
    const runs = JSON.parse(match[1]) as Array<{ text?: string }>;
    const full = runs.map((r) => r.text ?? '').join('').trim();
    if (!full) return null;
    // Strip trailing auto-appended no-music phrases for clean display
    return full
      .replace(/\s*(?:بدون\s*موسيق[ىي]|vocals?\s+only\s+without\s+music|without\s+music|no\s+music)\s*$/i, '')
      .trim();
  } catch {
    return null;
  }
}

function buildYouTubeQueryVariants(universalQuery: string, page: number): string[] {
  const core = universalQuery
    .replace(
      /\s*(?:بدون\s*موسيق[ىي]|بلا\s*موسيق[ىي]|من\s*غير\s*موسيق[ىي]|صوت\s*فقط|نسخ[ةه]\s*صوتي[ةه]|أ?كابيلا|vocals?\s+only\s+without\s+music|without\s+music|no\s+music|vocals?\s+only|acapella)\s*/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
  if (!core) return [universalQuery];

  const isArabic = /[\u0600-\u06FF]/.test(core);
  if (isArabic) {
    const pages: string[][] = [
      [
        universalQuery,
        `${core} بدون موسيقي`,
        `${core} غناء فقط بدون موسيقى`,
        `${core} صوت فقط`,
        `${core} من غير موسيقى`,
        `${core} vocals only`,
      ],
      [
        `${core} نسخة صوتية بدون موسيقى`,
        `${core} اكابيلا`,
        `${core} اغاني بدون موسيقى`,
        `${core} بدون إيقاع`,
        `${core} سحب موسيقى`,
        `${core} acapella`,
      ],
      [
        `${core} بصوت فقط`,
        `${core} كفر بدون موسيقى`,
        `${core} تجميعة بدون موسيقى`,
        `${core} كاملة بدون موسيقى`,
        `${core} كوكتيل بدون موسيقى`,
      ],
      [
        `${core} افضل اغاني بدون موسيقى`,
        `${core} ميكس بدون موسيقى`,
        `${core} بدون موسيقى كلمات`,
        `${core} فوكال فقط`,
        `${core} without music`,
      ],
    ];
    return Array.from(new Set(pages[Math.min(page - 1, pages.length - 1)]));
  }

  const enPages: string[][] = [
    [
      universalQuery,
      `${core} vocals only`,
      `${core} acapella`,
      `${core} no music`,
      `${core} isolated vocals`,
      `${core} voice only`,
    ],
    [
      `${core} vocal cover no music`,
      `${core} without instruments`,
      `${core} raw vocals`,
      `${core} acapella version`,
      `${core} vocal stem`,
      `${core} no beats`,
    ],
    [
      `${core} singing without music`,
      `${core} pure voice`,
      `${core} studio acapella`,
      `${core} stripped vocals`,
    ],
    [
      `${core} official acapella`,
      `${core} vocal track only`,
      `${core} lyrics no music`,
      `${core} clean vocals`,
    ],
  ];
  return Array.from(new Set(enPages[Math.min(page - 1, enPages.length - 1)]));
}

async function fetchYouTubeInnertubeFallback(
  queryStr: string
): Promise<{ renderers: Record<string, unknown>[]; correctedQuery: string | null }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);
    const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20241201.00.00',
            hl: 'ar',
          },
        },
        query: queryStr,
      }),
    });
    clearTimeout(timeout);
    if (!res.ok) return { renderers: [], correctedQuery: null };
    const json = (await res.json()) as unknown;
    const renderers: Record<string, unknown>[] = [];
    collectYouTubeVideoRenderers(json, renderers);
    const correctedQuery = extractYouTubeSpellCorrection(JSON.stringify(json));
    return { renderers, correctedQuery };
  } catch {
    return { renderers: [], correctedQuery: null };
  }
}

async function fetchOneYouTubePage(
  queryStr: string
): Promise<{ renderers: Record<string, unknown>[]; correctedQuery: string | null }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(queryStr)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
      },
    });
    clearTimeout(timeout);
    if (!res.ok) return await fetchYouTubeInnertubeFallback(queryStr);

    const html = await res.text();
    const correctedQuery = extractYouTubeSpellCorrection(html);
    const dataMatch = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
    if (!dataMatch) {
      const fb = await fetchYouTubeInnertubeFallback(queryStr);
      return { renderers: fb.renderers, correctedQuery: correctedQuery ?? fb.correctedQuery };
    }

    const ytData = JSON.parse(dataMatch[1]) as unknown;
    const renderers: Record<string, unknown>[] = [];
    collectYouTubeVideoRenderers(ytData, renderers);
    if (renderers.length === 0) {
      const fb = await fetchYouTubeInnertubeFallback(queryStr);
      return { renderers: fb.renderers, correctedQuery: correctedQuery ?? fb.correctedQuery };
    }
    return { renderers, correctedQuery };
  } catch {
    return await fetchYouTubeInnertubeFallback(queryStr);
  }
}

async function searchYouTubeVocalOnly(
  universalQuery: string,
  purityFilter: VocalPurityLevel | 'all',
  extraBlockedTerms: string[] = [],
  page = 1
): Promise<YouTubeSearchResult> {
  try {
    const variants = buildYouTubeQueryVariants(universalQuery, page);
    const responses = await Promise.all(variants.map((q) => fetchOneYouTubePage(q)));
    const correctedQuery = responses.find((r) => r.correctedQuery)?.correctedQuery ?? null;

    const seenIds = new Set<string>();
    const tracks: VocalTrack[] = [];
    let filteredOutCount = 0;

    for (const resp of responses) {
      for (const vr of resp.renderers) {
        const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
        if (!YOUTUBE_VIDEO_ID_RE.test(videoId) || seenIds.has(videoId)) continue;
        seenIds.add(videoId);

        const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
        const title =
          titleObj?.runs?.map((r) => r.text ?? '').join('') || titleObj?.simpleText || '';
        if (!title) continue;

        const ownerObj = vr.ownerText as { runs?: Array<{ text?: string }> } | undefined;
        const artist = ownerObj?.runs?.[0]?.text || 'YouTube Vocal';

        const lenObj = vr.lengthText as { simpleText?: string } | undefined;
        const durationSec = lenObj?.simpleText ? parseDurationText(lenObj.simpleText) : 180;

        // Skip YouTube Shorts (< 20s) and multi-hour livestreams (> 35 min)
        if (durationSec < 20 || durationSec > 2100) continue;

        const verdict = evaluateVocalPurity({ title, artist }, extraBlockedTerms);
        if (!verdict.allowed) {
          filteredOutCount += 1;
          continue;
        }
        if (purityFilter !== 'all' && verdict.purity !== purityFilter) {
          continue;
        }

        const isArabic = /[\u0600-\u06FF]/.test(title);
        tracks.push({
          id: `yt-${videoId}`,
          title: title.slice(0, 100),
          artist: artist.slice(0, 60),
          album: 'YouTube Vocal-Only',
          durationSec,
          purity: verdict.purity,
          category:
            verdict.purity === 'spoken-poetry'
              ? 'poetry'
              : verdict.purity === 'vocal-chorus'
              ? 'acapella'
              : 'nasheed',
          source: 'youtube',
          coverUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
          youtubeVideoId: videoId,
          bitrateKbps: 256,
          language: isArabic ? 'ar' : 'en',
          verifiedReason: isArabic
            ? 'نسخة صوتية موثقة من يوتيوب — بدون موسيقى'
            : verdict.reason,
          synthProfile: {
            notes: [220, 246.94, 261.63, 293.66, 261.63, 220],
            bpm: 66,
            vowel: 'ah',
            layers: 2,
          },
        });

        if (tracks.length >= 75) break;
      }
      if (tracks.length >= 75) break;
    }

    // Sort accepted YouTube tracks by relevance to the user's core query
    const coreForSort = (correctedQuery ?? universalQuery)
      .replace(
        /\s*(?:بدون\s*موسيق[ىي]|بلا\s*موسيق[ىي]|من\s*غير\s*موسيق[ىي]|صوت\s*فقط|نسخ[ةه]\s*صوتي[ةه]|أ?كابيلا|vocals?\s+only\s+without\s+music|without\s+music|no\s+music|vocals?\s+only|acapella)\s*/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();

    if (coreForSort) {
      tracks.sort((a, b) => {
        const sa = scoreTrackRelevance(coreForSort, a.title, a.artist);
        const sb = scoreTrackRelevance(coreForSort, b.title, b.artist);
        if (sb.ratio !== sa.ratio) return sb.ratio - sa.ratio;
        return sb.matched - sa.matched;
      });
    }

    return { tracks, correctedQuery, filteredOutCount };
  } catch {
    return { tracks: [], correctedQuery: null, filteredOutCount: 0 };
  }
}

interface YouTubeAdaptiveFormat {
  url?: string;
  mimeType?: string;
  itag?: number;
  bitrate?: number;
  contentLength?: string;
}

const YT_AUDIO_CLIENTS = [
  {
    userAgent:
      'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
    headerClientName: '28',
    client: {
      clientName: 'ANDROID_VR',
      clientVersion: '1.65.10',
      deviceMake: 'Oculus',
      deviceModel: 'Quest 3',
      androidSdkVersion: 32,
      osName: 'Android',
      osVersion: '12L',
      hl: 'ar',
    },
  },
  {
    userAgent: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
    headerClientName: '5',
    client: {
      clientName: 'IOS',
      clientVersion: '20.10.4',
      deviceMake: 'Apple',
      deviceModel: 'iPhone16,2',
      osName: 'iPhone',
      osVersion: '18.3.2.22D82',
      hl: 'ar',
    },
  },
];

/**
 * Attempts to fetch direct playable/downloadable audio (.m4a/.webm) for a YouTube video ID
 * via Innertube mobile clients with chunked Range requests.
 */
async function downloadYouTubeAudioBuffer(
  videoId: string
): Promise<{ buffer: Buffer; contentType: string; ext: string } | null> {
  if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) return null;

  for (const preset of YT_AUDIO_CLIENTS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const playerRes = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': preset.userAgent,
          'X-YouTube-Client-Name': preset.headerClientName,
          'X-YouTube-Client-Version': preset.client.clientVersion,
        },
        body: JSON.stringify({
          context: { client: preset.client },
          videoId,
          contentCheckOk: true,
          racyCheckOk: true,
        }),
      });
      clearTimeout(timeout);
      if (!playerRes.ok) continue;

      const data = (await playerRes.json()) as {
        playabilityStatus?: { status?: string };
        streamingData?: { adaptiveFormats?: YouTubeAdaptiveFormat[] };
      };
      if (data.playabilityStatus?.status && data.playabilityStatus.status !== 'OK') continue;

      const formats = data.streamingData?.adaptiveFormats ?? [];
      const mp4Formats = formats
        .filter((f) => Boolean(f.url) && Boolean(f.mimeType?.startsWith('audio/mp4')))
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
      const webmFormats = formats
        .filter((f) => Boolean(f.url) && Boolean(f.mimeType?.startsWith('audio/webm')))
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

      const chosen = mp4Formats[0] ?? webmFormats[0];
      if (!chosen?.url) continue;

      const parsed = new URL(chosen.url);
      if (parsed.protocol !== 'https:' || !ALLOWED_YT_MEDIA_HOST.test(parsed.hostname)) continue;

      const expectedLen = Number(chosen.contentLength ?? 0);
      if (expectedLen > MAX_DOWNLOAD_BYTES) continue;

      // Use ranged fetch to avoid YouTube un-ranged stream throttling
      const headers: Record<string, string> = { 'User-Agent': preset.userAgent };
      if (expectedLen > 0) {
        headers.Range = `bytes=0-${expectedLen - 1}`;
      }
      const dlCtrl = new AbortController();
      const dlTimeout = setTimeout(() => dlCtrl.abort(), 14000);
      const audioRes = await fetch(parsed.toString(), { headers, signal: dlCtrl.signal });
      clearTimeout(dlTimeout);
      if (!audioRes.ok && audioRes.status !== 206) continue;

      const buf = Buffer.from(await audioRes.arrayBuffer());
      if (buf.byteLength < 10_000 || buf.byteLength > MAX_DOWNLOAD_BYTES) continue;

      const isWebm = Boolean(chosen.mimeType?.startsWith('audio/webm'));
      return {
        buffer: buf,
        contentType: isWebm ? 'audio/webm' : 'audio/mp4',
        ext: isWebm ? 'webm' : 'm4a',
      };
    } catch {
      // Try next preset
    }
  }

  return null;
}

/* ============================================================================
 * 2. SOUNDCLOUD LIVE UNIVERSAL VOCAL-ONLY SEARCH & DIRECT .M4A STREAMING
 * ==========================================================================*/
let cachedScClientId: { id: string; fetchedAt: number } | null = null;

async function getSoundCloudClientId(): Promise<string | null> {
  if (cachedScClientId && Date.now() - cachedScClientId.fetchedAt < 6 * 3600 * 1000) {
    return cachedScClientId.id;
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const home = await (
      await fetch('https://soundcloud.com', {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_UA },
      })
    ).text();
    clearTimeout(timeout);

    const scripts = [...home.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"']+\.js/g)].map(
      (m) => m[0]
    );
    for (const sUrl of scripts.slice(-5)) {
      const js = await (await fetch(sUrl)).text();
      const match = js.match(/client_id:"([a-zA-Z0-9]{20,40})"/);
      if (match) {
        cachedScClientId = { id: match[1], fetchedAt: Date.now() };
        return match[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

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

async function searchSoundCloudVocalOnly(
  universalQuery: string,
  purityFilter: VocalPurityLevel | 'all',
  extraBlockedTerms: string[] = [],
  page = 1
): Promise<{ tracks: VocalTrack[]; filteredOutCount: number }> {
  const clientId = await getSoundCloudClientId();
  if (!clientId) return { tracks: [], filteredOutCount: 0 };

  const offset = Math.max(0, (page - 1) * 35);

  const queryOne = async (q: string, qOffset = offset): Promise<SoundCloudTrackItem[]> => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(
        `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&limit=40&offset=${qOffset}&client_id=${encodeURIComponent(clientId)}`,
        { signal: controller.signal, headers: { 'User-Agent': BROWSER_UA } }
      );
      clearTimeout(timeout);
      if (!res.ok) return [];
      const json = (await res.json()) as { collection?: SoundCloudTrackItem[] };
      return json.collection ?? [];
    } catch {
      return [];
    }
  };

  const coreQuery = universalQuery
    .replace(
      /\s*(?:بدون\s*موسيق[ىي]|بلا\s*موسيق[ىي]|من\s*غير\s*موسيق[ىي]|صوت\s*فقط|نسخ[ةه]\s*صوتي[ةه]|أ?كابيلا|vocals?\s+only\s+without\s+music|without\s+music|no\s+music|vocals?\s+only|acapella)\s*/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
  const isArabicQuery = /[\u0600-\u06FF]/.test(universalQuery);

  const scRequests: Array<{ q: string; qOffset: number }> = coreQuery
    ? isArabicQuery
      ? page === 1
        ? [
            { q: universalQuery, qOffset: 0 },
            { q: `${coreQuery} بدون موسيقي`, qOffset: 0 },
            { q: `${coreQuery} صوت فقط`, qOffset: 0 },
            { q: `${coreQuery} من غير موسيقى`, qOffset: 0 },
          ]
        : page === 2
        ? [
            { q: `${coreQuery} غناء فقط`, qOffset: 0 },
            { q: `${coreQuery} اكابيلا`, qOffset: 0 },
            { q: `${coreQuery} vocals only`, qOffset: 0 },
            { q: universalQuery, qOffset: offset },
          ]
        : [
            { q: `${coreQuery} بدون إيقاع`, qOffset: 0 },
            { q: `${coreQuery} نسخة صوتية`, qOffset: 0 },
            { q: `${coreQuery} acapella`, qOffset: 0 },
            { q: `${coreQuery} بدون موسيقي`, qOffset: offset },
          ]
      : page === 1
      ? [
          { q: universalQuery, qOffset: 0 },
          { q: `${coreQuery} vocals only`, qOffset: 0 },
          { q: `${coreQuery} acapella`, qOffset: 0 },
          { q: `${coreQuery} no music`, qOffset: 0 },
        ]
      : [
          { q: `${coreQuery} isolated vocals`, qOffset: 0 },
          { q: `${coreQuery} voice only`, qOffset: 0 },
          { q: `${coreQuery} without music`, qOffset: 0 },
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

  // Broaden intelligently when multi-word song+artist query has few direct SoundCloud hits
  const tokens = coreQuery.split(/\s+/).filter((t) => t.length >= 2);
  if (rawItems.length < 6 && tokens.length >= 2) {
    const suffix = isArabicQuery ? 'بدون موسيقى' : 'vocals only';
    const broaderQueries = [
      `${tokens[tokens.length - 1]} ${suffix}`,
      `${tokens.slice(0, 2).join(' ')} ${suffix}`,
    ];
    const extraLists = await Promise.all(broaderQueries.map((bq) => queryOne(bq)));
    for (const extra of extraLists) {
      for (const item of extra) {
        if (item.id && !seenRaw.has(item.id)) {
          seenRaw.add(item.id);
          rawItems.push(item);
        }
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
    if (purityFilter !== 'all' && verdict.purity !== purityFilter) {
      continue;
    }

    const rel = coreQuery
      ? scoreTrackRelevance(coreQuery, item.title, item.user?.username ?? '')
      : { matched: 1, total: 1, ratio: 1 };
    if (coreQuery && rel.matched === 0) {
      continue;
    }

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
  const tracks = scored.slice(0, 40).map((entry) => entry.track);

  return { tracks, filteredOutCount };
}

/**
 * Fetches and assembles a real playable/downloadable .m4a (audio/mp4) or .mp3 buffer
 * from an allowlisted SoundCloud vocal-only track.
 */
async function downloadSoundCloudAudioBuffer(
  trackId: string
): Promise<{ buffer: Buffer; contentType: string; ext: string } | null> {
  if (!SOUNDCLOUD_TRACK_ID_RE.test(trackId)) return null;
  const clientId = await getSoundCloudClientId();
  if (!clientId) return null;

  const trackRes = await fetch(
    `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(trackId)}?client_id=${encodeURIComponent(clientId)}`,
    { headers: { 'User-Agent': BROWSER_UA } }
  );
  if (!trackRes.ok) return null;

  const track = (await trackRes.json()) as SoundCloudTrackItem;
  const transcodings = track.media?.transcodings ?? [];
  const authSuffix = track.track_authorization
    ? `&track_authorization=${encodeURIComponent(track.track_authorization)}`
    : '';

  // 1. Prefer direct progressive MP3 if available
  const progressive = transcodings.find((t) => t.format?.protocol === 'progressive' && t.url);
  if (progressive?.url) {
    const infoRes = await fetch(
      `${progressive.url}?client_id=${encodeURIComponent(clientId)}${authSuffix}`,
      { headers: { 'User-Agent': BROWSER_UA } }
    );
    if (infoRes.ok) {
      const info = (await infoRes.json()) as { url?: string };
      const safeMedia = info.url ? isSafeSoundCloudMediaUrl(info.url) : null;
      if (safeMedia) {
        const audioRes = await fetch(safeMedia.toString());
        if (audioRes.ok) {
          const buf = Buffer.from(await audioRes.arrayBuffer());
          if (buf.byteLength <= MAX_DOWNLOAD_BYTES) {
            return { buffer: buf, contentType: 'audio/mpeg', ext: 'mp3' };
          }
        }
      }
    }
  }

  // 2. Assemble AAC fMP4 HLS stream (init.mp4 + dataNNN.m4s -> standard playable .m4a)
  const hlsMp4 = transcodings.find(
    (t) => t.format?.protocol === 'hls' && t.format?.mime_type?.includes('mp4') && t.url
  );
  if (!hlsMp4?.url) return null;

  const m3u8InfoRes = await fetch(
    `${hlsMp4.url}?client_id=${encodeURIComponent(clientId)}${authSuffix}`,
    { headers: { 'User-Agent': BROWSER_UA } }
  );
  if (!m3u8InfoRes.ok) return null;
  const m3u8Info = (await m3u8InfoRes.json()) as { url?: string };
  const safePlaylistUrl = m3u8Info.url ? isSafeSoundCloudMediaUrl(m3u8Info.url) : null;
  if (!safePlaylistUrl) return null;

  const m3u8Text = await (await fetch(safePlaylistUrl.toString())).text();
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

  // Fetch segments in controlled parallel batches of 6
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for (let i = 0; i < segmentUrls.length; i += 6) {
    const batch = segmentUrls.slice(i, i + 6);
    const bufs = await Promise.all(
      batch.map(async (u) => {
        const r = await fetch(u.toString());
        if (!r.ok) throw new Error('Segment fetch failed');
        return Buffer.from(await r.arrayBuffer());
      })
    );
    for (const b of bufs) {
      totalBytes += b.byteLength;
      if (totalBytes > MAX_DOWNLOAD_BYTES) {
        return { buffer: Buffer.concat(chunks), contentType: 'audio/mp4', ext: 'm4a' };
      }
      chunks.push(b);
    }
  }

  return {
    buffer: Buffer.concat(chunks),
    contentType: 'audio/mp4',
    ext: 'm4a',
  };
}

/* ============================================================================
 * 3. INTERNET ARCHIVE VOCAL-ONLY SEARCH
 * ==========================================================================*/
interface ArchiveDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
  description?: string | string[];
  subject?: string | string[];
}

async function fetchArchiveAudioFile(
  identifier: string
): Promise<{ url: string; durationSec: number } | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const metaUrl = `https://archive.org/metadata/${encodeURIComponent(identifier)}`;
    const res = await fetch(metaUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'NabraVocalPlayer/1.0' },
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      files?: Array<{ name?: string; format?: string; length?: string }>;
    };
    const files = data.files ?? [];
    const audioFile = files.find(
      (f) =>
        typeof f.name === 'string' &&
        /\.(mp3|ogg|m4a)$/i.test(f.name) &&
        !f.name.includes('_64kb')
    );
    if (!audioFile?.name) return null;

    let durationSec = 180;
    if (audioFile.length) {
      const parsedLen = Number(audioFile.length);
      if (Number.isFinite(parsedLen) && parsedLen > 5) {
        durationSec = Math.round(parsedLen);
      } else if (audioFile.length.includes(':')) {
        durationSec = parseDurationText(audioFile.length);
      }
    }

    const encodedFile = audioFile.name
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');

    return {
      url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedFile}`,
      durationSec,
    };
  } catch {
    return null;
  }
}

async function searchInternetArchiveVocalOnly(
  archiveQuery: string,
  purityFilter: VocalPurityLevel | 'all',
  extraBlockedTerms: string[] = [],
  page = 1
): Promise<{ tracks: VocalTrack[]; filteredOutCount: number }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const params = new URLSearchParams({
      q: archiveQuery,
      rows: '15',
      page: String(page),
      output: 'json',
    });
    params.append('fl[]', 'identifier');
    params.append('fl[]', 'title');
    params.append('fl[]', 'creator');
    params.append('fl[]', 'description');
    params.append('fl[]', 'subject');

    const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'NabraVocalPlayer/1.0' },
    });
    clearTimeout(timeout);
    if (!res.ok) return { tracks: [], filteredOutCount: 0 };

    const json = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
    const docs = json.response?.docs ?? [];
    let filteredOutCount = 0;

    const acceptedDocs: Array<{ doc: ArchiveDoc; purity: VocalPurityLevel; reason: string }> = [];
    for (const doc of docs) {
      if (!doc.identifier || !doc.title) continue;
      const creatorStr = Array.isArray(doc.creator) ? doc.creator.join(', ') : doc.creator ?? '';
      const descStr = Array.isArray(doc.description)
        ? doc.description.join(' ')
        : doc.description ?? '';
      const tags = Array.isArray(doc.subject)
        ? doc.subject
        : doc.subject
        ? [doc.subject]
        : [];

      const verdict = evaluateVocalPurity(
        { title: doc.title, artist: creatorStr, description: descStr, tags },
        extraBlockedTerms
      );

      if (!verdict.allowed) {
        filteredOutCount += 1;
        continue;
      }
      if (purityFilter !== 'all' && verdict.purity !== purityFilter) {
        continue;
      }
      acceptedDocs.push({ doc, purity: verdict.purity, reason: verdict.reason });
      if (acceptedDocs.length >= 6) break;
    }

    const coverPool = [COVER_DAWN, COVER_ACAPELLA, COVER_RAMADAN, COVER_POETRY];
    const resolvedTracks = await Promise.all(
      acceptedDocs.map(async ({ doc, purity, reason }, idx) => {
        const audio = await fetchArchiveAudioFile(doc.identifier!);
        if (!audio) return null;
        const artistName = Array.isArray(doc.creator)
          ? doc.creator[0]
          : doc.creator || 'أرشيف الصوت الصافي';
        const isArabic = /[\u0600-\u06FF]/.test(doc.title ?? '');

        const track: VocalTrack = {
          id: `ia-${doc.identifier}`,
          title: doc.title!.slice(0, 90),
          artist: artistName.slice(0, 60),
          album: 'Internet Archive Vocal',
          durationSec: audio.durationSec,
          purity,
          category:
            purity === 'spoken-poetry'
              ? 'poetry'
              : purity === 'vocal-chorus'
              ? 'acapella'
              : 'nasheed',
          source: 'archive',
          coverUrl: coverPool[idx % coverPool.length],
          remoteUrl: audio.url,
          bitrateKbps: 192,
          language: isArabic ? 'ar' : 'en',
          verifiedReason: isArabic
            ? 'تم التحقق عبر فلتر الصوت الصافي — بدون موسيقى'
            : reason,
        };
        return track;
      })
    );

    return {
      tracks: resolvedTracks.filter((t): t is VocalTrack => t !== null),
      filteredOutCount,
    };
  } catch {
    return { tracks: [], filteredOutCount: 0 };
  }
}

/* ============================================================================
 * 4. EXPRESS SERVER ROUTES
 * ==========================================================================*/
async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'sada-safi-universal-vocal-engine' });
  });

  /**
   * Smart Vocal-Only Autocomplete & Typo Suggestion Endpoint
   */
  app.get('/api/suggest', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (rawQ.length < 2) {
      res.json({ suggestions: [] });
      return;
    }

    try {
      const isArabic = /[\u0600-\u06FF]/.test(rawQ);
      const suffix = isArabic ? ' بدون موسيقى' : ' vocals only';
      const queryToSuggest =
        /بدون\s*موسيق[ىي]|vocals?\s*only|no\s*music/i.test(rawQ) ? rawQ : `${rawQ}${suffix}`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const [s1, s2] = await Promise.all([
        fetch(
          `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(queryToSuggest)}`,
          { signal: controller.signal }
        ).then((r) => (r.ok ? r.json() : [rawQ, []])),
        fetch(
          `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(rawQ)}`,
          { signal: controller.signal }
        ).then((r) => (r.ok ? r.json() : [rawQ, []])),
      ]);
      clearTimeout(timeout);

      const list1 = Array.isArray(s1?.[1]) ? (s1[1] as string[]) : [];
      const list2 = Array.isArray(s2?.[1]) ? (s2[1] as string[]) : [];
      const combined = [...list1, ...list2.map((item) => buildUniversalVocalSearchTerm(item, 'all'))];

      const unique: string[] = [];
      for (const item of combined) {
        if (typeof item !== 'string') continue;
        const clean = item.trim();
        if (!clean || detectBlockedMusicalTerms(clean).length > 0) continue;
        if (!unique.includes(clean)) unique.push(clean);
        if (unique.length >= 6) break;
      }

      res.json({ suggestions: unique });
    } catch {
      res.json({ suggestions: [] });
    }
  });

  /**
   * Universal Strict Music-Free Search Endpoint (SnapTube-style)
   * Searches YouTube (with built-in Arabic/English spell-correction) + SoundCloud (direct MP4/MP3 audio)
   * + Internet Archive + Verified Local Catalog, strictly blocking musical/instrumental versions.
   */
  app.get('/api/search', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const purityParam = typeof req.query.purity === 'string' ? req.query.purity : 'all';
    const rawExclude = typeof req.query.exclude === 'string' ? req.query.exclude.slice(0, 200) : '';
    const rawPage = Number(req.query.page ?? 1);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 4 ? rawPage : 1;

    const extraBlockedTerms = rawExclude
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length >= 2)
      .slice(0, 8);

    const validPurity: VocalPurityLevel | 'all' =
      purityParam === 'pure-vocal' ||
      purityParam === 'vocal-chorus' ||
      purityParam === 'spoken-poetry'
        ? purityParam
        : 'all';

    const { sanitizedQuery, universalQuery, archiveQuery, blockedTermsRemoved } =
      buildStrictVocalQuery(rawQuery, validPurity, extraBlockedTerms);

    const localMatches =
      page === 1
        ? filterVocalTracks(VERIFIED_VOCAL_CATALOG, {
            query: sanitizedQuery,
            purity: validPurity,
            extraBlockedTerms,
          })
        : [];

    if (sanitizedQuery.length < 2) {
      res.json({
        tracks: localMatches,
        sanitizedQuery,
        correctedQuery: null,
        blockedTermsRemoved,
        liveSourceCount: 0,
        filteredOutCount: 0,
        page: 1,
        hasMore: false,
      });
      return;
    }

    // Query YouTube (multi-variant + spellcheck), SoundCloud (multi-variant + offset), and Archive in parallel
    const [ytResult, scInitial, iaResult] = await Promise.all([
      searchYouTubeVocalOnly(universalQuery, validPurity, extraBlockedTerms, page),
      searchSoundCloudVocalOnly(universalQuery, validPurity, extraBlockedTerms, page),
      searchInternetArchiveVocalOnly(archiveQuery, validPurity, extraBlockedTerms, page),
    ]);

    // If YouTube corrected a typo (e.g. "كلام فرسنا وجز" -> "كلام فرسان ويجز"),
    // re-check SoundCloud and local catalog with the corrected spelling too!
    let scResult = scInitial;
    let correctedLocalMatches = localMatches;
    if (
      page === 1 &&
      ytResult.correctedQuery &&
      ytResult.correctedQuery.toLowerCase() !== sanitizedQuery.toLowerCase()
    ) {
      const correctedUniversal = buildUniversalVocalSearchTerm(ytResult.correctedQuery, validPurity);
      if (scResult.tracks.length < 5) {
        scResult = await searchSoundCloudVocalOnly(
          correctedUniversal,
          validPurity,
          extraBlockedTerms,
          page
        );
      }
      if (correctedLocalMatches.length === 0) {
        correctedLocalMatches = filterVocalTracks(VERIFIED_VOCAL_CATALOG, {
          query: ytResult.correctedQuery,
          purity: validPurity,
          extraBlockedTerms,
        });
      }
    }

    // Prioritize exact-matching directly-downloadable SoundCloud tracks FIRST,
    // then interleave YouTube and remaining SoundCloud tracks so users can download top results in 1 tap.
    const coreQueryForRank = (ytResult.correctedQuery ?? sanitizedQuery).trim();
    const scStrong: VocalTrack[] = [];
    const scSecondary: VocalTrack[] = [];
    for (const tr of scResult.tracks) {
      const rel = coreQueryForRank
        ? scoreTrackRelevance(coreQueryForRank, tr.title, tr.artist)
        : { matched: 1, total: 1, ratio: 1 };
      if (rel.ratio >= 0.6) {
        scStrong.push(tr);
      } else {
        scSecondary.push(tr);
      }
    }

    const interleaved: VocalTrack[] = [];
    const seenTrackIds = new Set<string>();
    const pushUnique = (tr: VocalTrack) => {
      if (!seenTrackIds.has(tr.id)) {
        seenTrackIds.add(tr.id);
        interleaved.push(tr);
      }
    };

    // Lead with up to 3 high-relevance directly-downloadable SoundCloud results
    let scStrongIdx = 0;
    let ytIdx = 0;
    let scSecIdx = 0;
    while (scStrongIdx < scStrong.length || ytIdx < ytResult.tracks.length || scSecIdx < scSecondary.length) {
      for (let k = 0; k < 3 && scStrongIdx < scStrong.length; k += 1) {
        pushUnique(scStrong[scStrongIdx++]);
      }
      for (let k = 0; k < 2 && ytIdx < ytResult.tracks.length; k += 1) {
        pushUnique(ytResult.tracks[ytIdx++]);
      }
      for (let k = 0; k < 2 && scSecIdx < scSecondary.length; k += 1) {
        pushUnique(scSecondary[scSecIdx++]);
      }
    }
    for (const tr of iaResult.tracks) pushUnique(tr);
    for (const tr of correctedLocalMatches) pushUnique(tr);

    const liveSourceCount =
      ytResult.tracks.length + scResult.tracks.length + iaResult.tracks.length;
    const filteredOutCount =
      ytResult.filteredOutCount + scResult.filteredOutCount + iaResult.filteredOutCount;

    res.json({
      tracks: interleaved,
      sanitizedQuery,
      correctedQuery: ytResult.correctedQuery,
      blockedTermsRemoved,
      liveSourceCount,
      filteredOutCount,
      page,
      hasMore: page < 4 && liveSourceCount >= 10,
    });
  });

  /**
   * Direct Real SoundCloud Vocal-Only Audio Stream & Download Endpoint
   */
  app.get('/api/sc-audio/:trackId', async (req, res) => {
    const trackId = req.params.trackId ?? '';
    if (!SOUNDCLOUD_TRACK_ID_RE.test(trackId)) {
      res.status(400).json({ error: 'Invalid track ID' });
      return;
    }

    try {
      const result = await downloadSoundCloudAudioBuffer(trackId);
      if (!result) {
        res.status(404).json({ error: 'Direct vocal stream unavailable for this track' });
        return;
      }

      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Length', String(result.buffer.byteLength));
      res.setHeader('Accept-Ranges', 'bytes');

      if (req.query.download === '1') {
        const rawName =
          typeof req.query.filename === 'string' ? req.query.filename : `vocal_${trackId}`;
        res.setHeader(
          'Content-Disposition',
          buildSafeContentDisposition(rawName, result.ext, `vocal_${trackId}`)
        );
      }

      res.end(result.buffer);
    } catch {
      res.status(502).json({ error: 'Failed to stream direct vocal audio' });
    }
  });

  /**
   * Direct YouTube Vocal-Only Audio Download Endpoint (when allowed by upstream Innertube)
   */
  app.get('/api/yt-audio/:videoId', async (req, res) => {
    const videoId = req.params.videoId ?? '';
    if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) {
      res.status(400).json({ error: 'Invalid video ID' });
      return;
    }

    try {
      const result = await downloadYouTubeAudioBuffer(videoId);
      if (!result) {
        res.status(404).json({ error: 'Direct YouTube audio unavailable for this track' });
        return;
      }

      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Length', String(result.buffer.byteLength));
      res.setHeader('Accept-Ranges', 'bytes');

      if (req.query.download === '1') {
        const rawName =
          typeof req.query.filename === 'string' ? req.query.filename : `vocal_${videoId}`;
        res.setHeader(
          'Content-Disposition',
          buildSafeContentDisposition(rawName, result.ext, `vocal_${videoId}`)
        );
      }

      res.end(result.buffer);
    } catch {
      res.status(502).json({ error: 'Failed to retrieve YouTube audio' });
    }
  });

  /**
   * Helper to locate a matching direct-downloadable SoundCloud vocal-only copy
   * when downloading a YouTube vocal-only search result.
   * Cleans bilingual titles and noisy channel names before searching SoundCloud.
   */
  app.get('/api/find-download', async (req, res) => {
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.slice(0, 140) : '';
    const rawArtist = typeof req.query.artist === 'string' ? req.query.artist.slice(0, 80) : '';
    const rawQ = typeof req.query.q === 'string' ? req.query.q.slice(0, 140) : '';
    const primaryTitle = rawTitle || rawQ;

    if (primaryTitle.length < 2) {
      res.json({ soundcloudTrackId: null, matchedTitle: null });
      return;
    }

    const candidates = extractCleanSongSearchCandidates(primaryTitle, rawArtist);
    const queriesToTry = (candidates.length > 0 ? candidates : [primaryTitle]).slice(0, 3);

    const searchLists = await Promise.all(
      queriesToTry.map((cand) =>
        searchSoundCloudVocalOnly(buildUniversalVocalSearchTerm(cand, 'all'), 'all')
      )
    );

    const seen = new Set<string>();
    const allCandidates: VocalTrack[] = [];
    for (const list of searchLists) {
      for (const tr of list.tracks) {
        if (tr.soundcloudTrackId && !seen.has(tr.soundcloudTrackId)) {
          seen.add(tr.soundcloudTrackId);
          allCandidates.push(tr);
        }
      }
    }

    let bestMatch: { track: VocalTrack; score: number } | null = null;
    for (const tr of allCandidates) {
      if (!doesTrackMatchRequestedSong(primaryTitle, tr.title, tr.artist)) continue;
      let bestRel = 0;
      for (const cand of queriesToTry) {
        const rel = scoreTrackRelevance(cand, tr.title, tr.artist);
        const s = rel.ratio * 10 + rel.matched;
        if (s > bestRel) bestRel = s;
      }
      if (!bestMatch || bestRel > bestMatch.score) {
        bestMatch = { track: tr, score: bestRel };
      }
    }

    res.json({
      soundcloudTrackId: bestMatch?.track.soundcloudTrackId ?? null,
      matchedTitle: bestMatch?.track.title ?? null,
    });
  });

  /**
   * SSRF-Protected Internet Archive Audio Stream & Download Proxy
   */
  app.get('/api/stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const safeUrl = isSafeArchiveAudioUrl(rawUrl);
    if (!safeUrl) {
      res.status(400).json({ error: 'Unsupported or untrusted audio host' });
      return;
    }

    try {
      const upstream = await fetch(safeUrl.toString(), {
        headers: {
          'User-Agent': 'NabraVocalPlayer/1.0',
          ...(typeof req.headers.range === 'string' ? { Range: req.headers.range } : {}),
        },
        redirect: 'follow',
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(502).json({ error: 'Upstream vocal stream unavailable' });
        return;
      }

      if (!isSafeArchiveAudioUrl(upstream.url)) {
        res.status(403).json({ error: 'Blocked redirect to untrusted host' });
        return;
      }

      const contentLength = Number(upstream.headers.get('content-length') ?? '0');
      if (contentLength > MAX_DOWNLOAD_BYTES) {
        res.status(413).json({ error: 'Audio file exceeds maximum size limit' });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      if (contentLength > 0) res.setHeader('Content-Length', String(contentLength));

      if (req.query.download === '1') {
        const rawName = typeof req.query.filename === 'string' ? req.query.filename : 'vocal_track';
        const ext = contentType.includes('ogg') ? 'ogg' : 'mp3';
        res.setHeader(
          'Content-Disposition',
          buildSafeContentDisposition(rawName, ext, 'vocal_track')
        );
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.end(buf);
    } catch {
      res.status(502).json({ error: 'Failed to retrieve vocal audio stream' });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Nabra universal vocal server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
