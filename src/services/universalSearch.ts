import { CapacitorHttp } from '@capacitor/core';
import {
  COVER_ACAPELLA,
  COVER_DAWN,
  COVER_POETRY,
  COVER_RAMADAN,
  VERIFIED_VOCAL_CATALOG,
} from '../data/catalog';
import type { SearchResponsePayload, VocalPurityLevel, VocalTrack } from '../types/audio';
import {
  buildStrictVocalQuery,
  buildUniversalVocalSearchTerm,
  detectBlockedMusicalTerms,
  evaluateVocalPurity,
  filterVocalTracks,
  scoreTrackRelevance,
} from '../utils/vocalFilter';
import { isCapacitorNative } from './localStorageDb';
import { searchSoundCloudNative } from './nativeSoundCloud';

const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const ALLOWED_ARCHIVE_HOST = /^(?:archive\.org|[a-z0-9-]+\.(?:us|ca|eu)?\.?archive\.org)$/i;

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

function stripNoMusicSuffix(text: string): string {
  return text
    .replace(
      /\s*(?:بدون\s*موسيق[ىي]|بلا\s*موسيق[ىي]|من\s*غير\s*موسيق[ىي]|صوت\s*فقط|نسخ[ةه]\s*صوتي[ةه]|أ?كابيلا|vocals?\s+only\s+without\s+music|without\s+music|no\s+music|vocals?\s+only|acapella)\s*/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function collectVideoRenderersAndCorrection(
  node: unknown,
  out: Record<string, unknown>[],
  correctionRef: { value: string | null }
): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectVideoRenderersAndCorrection(item, out, correctionRef);
    return;
  }
  const obj = node as Record<string, unknown>;

  if (!correctionRef.value) {
    const corrNode =
      (obj.showingResultsForRenderer as Record<string, unknown> | undefined) ??
      (obj.didYouMeanRenderer as Record<string, unknown> | undefined);
    const correctedObj = corrNode?.correctedQuery as { runs?: Array<{ text?: string }> } | undefined;
    if (Array.isArray(correctedObj?.runs)) {
      const text = correctedObj.runs.map((r) => r.text ?? '').join('').trim();
      const cleaned = stripNoMusicSuffix(text);
      if (cleaned) correctionRef.value = cleaned;
    }
  }

  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    out.push(obj.videoRenderer as Record<string, unknown>);
    return;
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      collectVideoRenderersAndCorrection(val, out, correctionRef);
    }
  }
}

function buildNativeYouTubeVariants(universalQuery: string, page: number): string[] {
  const core = stripNoMusicSuffix(universalQuery);
  if (!core) return [universalQuery];
  const isArabic = /[\u0600-\u06FF]/.test(core);

  if (isArabic) {
    const pages: string[][] = [
      [
        `${core} بدون موسيقى`,
        `${core} صوت فقط`,
        `${core} اكابيلا`,
        `${core} vocals only`,
      ],
      [
        `${core} غناء فقط بدون موسيقى`,
        `${core} من غير موسيقى`,
        `${core} سحب موسيقى`,
        `${core} acapella`,
      ],
      [
        `${core} بدون إيقاع`,
        `${core} بدون لحن`,
        `${core} فوكال فقط`,
      ],
      [
        `${core} نسخة صوتية`,
        `${core} بصوت فقط`,
        `${core} without music`,
      ],
    ];
    return Array.from(new Set(pages[Math.min(Math.max(0, page - 1), pages.length - 1)]));
  }

  const enPages: string[][] = [
    [`${core} vocals only`, `${core} acapella`, `${core} no music`],
    [`${core} isolated vocals`, `${core} raw vocals`, `${core} voice only`],
    [`${core} vocal cover no music`, `${core} without instruments`, `${core} no beats`],
    [`${core} stripped vocals`, `${core} clean vocals`, `${core} vocal stem`],
  ];
  return Array.from(new Set(enPages[Math.min(Math.max(0, page - 1), enPages.length - 1)]));
}

async function searchYouTubeNativeInnertube(
  universalQuery: string,
  purityFilter: VocalPurityLevel | 'all',
  extraBlockedTerms: string[],
  page: number
): Promise<{ tracks: VocalTrack[]; correctedQuery: string | null; filteredOutCount: number }> {
  const variants = buildNativeYouTubeVariants(universalQuery, page);
  const correctionRef = { value: null as string | null };

  const responses = await Promise.all(
    variants.map(async (qStr): Promise<Record<string, unknown>[]> => {
      try {
        const res = await CapacitorHttp.post({
          url: 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
          headers: {
            'Content-Type': 'application/json',
            'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
          },
          data: {
            context: {
              client: {
                clientName: 'WEB',
                clientVersion: '2.20241201.00.00',
                hl: 'ar',
              },
            },
            query: qStr,
          },
        });
        if (res.status < 200 || res.status >= 300) return [];
        const json = safeParseJson<unknown>(res.data);
        if (!json) return [];
        const renderers: Record<string, unknown>[] = [];
        collectVideoRenderersAndCorrection(json, renderers, correctionRef);
        return renderers;
      } catch {
        return [];
      }
    })
  );

  const seenIds = new Set<string>();
  const tracks: VocalTrack[] = [];
  let filteredOutCount = 0;

  for (const list of responses) {
    for (const vr of list) {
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
      if (durationSec < 20 || durationSec > 2100) continue;

      const verdict = evaluateVocalPurity({ title, artist }, extraBlockedTerms);
      if (!verdict.allowed) {
        filteredOutCount += 1;
        continue;
      }
      if (purityFilter !== 'all' && verdict.purity !== purityFilter) continue;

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

      if (tracks.length >= 60) break;
    }
    if (tracks.length >= 60) break;
  }

  const core = stripNoMusicSuffix(correctionRef.value ?? universalQuery);
  if (core) {
    tracks.sort((a, b) => {
      const sa = scoreTrackRelevance(core, a.title, a.artist);
      const sb = scoreTrackRelevance(core, b.title, b.artist);
      if (sb.ratio !== sa.ratio) return sb.ratio - sa.ratio;
      return sb.matched - sa.matched;
    });
  }

  return { tracks, correctedQuery: correctionRef.value, filteredOutCount };
}

interface ArchiveDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
  description?: string | string[];
  subject?: string | string[];
}

async function fetchArchiveAudioFileNative(
  identifier: string
): Promise<{ url: string; durationSec: number } | null> {
  try {
    const res = await CapacitorHttp.get({
      url: `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
      headers: { Accept: 'application/json' },
    });
    if (res.status < 200 || res.status >= 300) return null;
    const data = safeParseJson<{ files?: Array<{ name?: string; length?: string }> }>(res.data);
    const files = data?.files ?? [];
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

async function searchArchiveNative(
  archiveQuery: string,
  purityFilter: VocalPurityLevel | 'all',
  extraBlockedTerms: string[],
  page: number
): Promise<{ tracks: VocalTrack[]; filteredOutCount: number }> {
  try {
    const params = new URLSearchParams({
      q: archiveQuery,
      rows: '12',
      page: String(page),
      output: 'json',
    });
    params.append('fl[]', 'identifier');
    params.append('fl[]', 'title');
    params.append('fl[]', 'creator');
    params.append('fl[]', 'description');
    params.append('fl[]', 'subject');

    const res = await CapacitorHttp.get({
      url: `https://archive.org/advancedsearch.php?${params.toString()}`,
      headers: { Accept: 'application/json' },
    });
    if (res.status < 200 || res.status >= 300) return { tracks: [], filteredOutCount: 0 };

    const json = safeParseJson<{ response?: { docs?: ArchiveDoc[] } }>(res.data);
    const docs = json?.response?.docs ?? [];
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
      if (purityFilter !== 'all' && verdict.purity !== purityFilter) continue;
      acceptedDocs.push({ doc, purity: verdict.purity, reason: verdict.reason });
      if (acceptedDocs.length >= 4) break;
    }

    const coverPool = [COVER_DAWN, COVER_ACAPELLA, COVER_RAMADAN, COVER_POETRY];
    const resolved = await Promise.all(
      acceptedDocs.map(async ({ doc, purity, reason }, idx) => {
        const audio = await fetchArchiveAudioFileNative(doc.identifier!);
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
      tracks: resolved.filter((t): t is VocalTrack => t !== null),
      filteredOutCount,
    };
  } catch {
    return { tracks: [], filteredOutCount: 0 };
  }
}

export interface UniversalSearchParams {
  query: string;
  purity: VocalPurityLevel | 'all';
  extraBlockedTerms?: string[];
  page?: number;
}

/**
 * Searches music-free vocal tracks on both Web (via Express /api/search) and
 * Android APK / Capacitor native (via direct CapacitorHttp YouTube Innertube + Archive.org).
 */
export async function searchUniversalVocalTracks({
  query,
  purity,
  extraBlockedTerms = [],
  page = 1,
}: UniversalSearchParams): Promise<SearchResponsePayload> {
  const safePage = Number.isInteger(page) && page >= 1 && page <= 4 ? page : 1;

  // 1. Web: prefer the Express /api/search backend (also includes SoundCloud direct audio)
  if (!isCapacitorNative()) {
    try {
      const params = new URLSearchParams({ q: query, purity, page: String(safePage) });
      if (extraBlockedTerms.length > 0) {
        params.set('exclude', extraBlockedTerms.join(','));
      }
      const res = await fetch(`/api/search?${params.toString()}`);
      if (res.ok) {
        return (await res.json()) as SearchResponsePayload;
      }
    } catch {
      // Fall through to offline/direct catalog fallback on web if server unreachable
    }
  }

  // 2. Native Android APK (CapacitorHttp — no Express backend inside APK)
  const { sanitizedQuery, universalQuery, archiveQuery, blockedTermsRemoved } =
    buildStrictVocalQuery(query, purity, extraBlockedTerms);

  const localMatches =
    safePage === 1
      ? filterVocalTracks(VERIFIED_VOCAL_CATALOG, {
          query: sanitizedQuery,
          purity,
          extraBlockedTerms,
        })
      : [];

  if (sanitizedQuery.length < 2) {
    return {
      tracks: localMatches,
      sanitizedQuery,
      correctedQuery: null,
      blockedTermsRemoved,
      liveSourceCount: 0,
      filteredOutCount: 0,
      page: 1,
      hasMore: false,
    };
  }

  if (isCapacitorNative()) {
    const [ytResult, scInitial, iaResult] = await Promise.all([
      searchYouTubeNativeInnertube(universalQuery, purity, extraBlockedTerms, safePage),
      searchSoundCloudNative(universalQuery, purity, extraBlockedTerms, safePage),
      searchArchiveNative(archiveQuery, purity, extraBlockedTerms, safePage),
    ]);

    let scResult = scInitial;
    if (
      safePage === 1 &&
      ytResult.correctedQuery &&
      ytResult.correctedQuery.toLowerCase() !== sanitizedQuery.toLowerCase() &&
      scResult.tracks.length < 5
    ) {
      const correctedUniversal = buildUniversalVocalSearchTerm(ytResult.correctedQuery, purity);
      scResult = await searchSoundCloudNative(
        correctedUniversal,
        purity,
        extraBlockedTerms,
        safePage
      );
    }

    const coreForRank = (ytResult.correctedQuery ?? sanitizedQuery).trim();
    const scStrong: VocalTrack[] = [];
    const scSecondary: VocalTrack[] = [];
    for (const tr of scResult.tracks) {
      const rel = coreForRank
        ? scoreTrackRelevance(coreForRank, tr.title, tr.artist)
        : { matched: 1, total: 1, ratio: 1 };
      if (rel.ratio >= 0.6) {
        scStrong.push(tr);
      } else {
        scSecondary.push(tr);
      }
    }

    const seen = new Set<string>();
    const merged: VocalTrack[] = [];
    const pushUnique = (tr: VocalTrack) => {
      if (!seen.has(tr.id)) {
        seen.add(tr.id);
        merged.push(tr);
      }
    };

    let scStrongIdx = 0;
    let ytIdx = 0;
    let scSecIdx = 0;
    while (
      scStrongIdx < scStrong.length ||
      ytIdx < ytResult.tracks.length ||
      scSecIdx < scSecondary.length
    ) {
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
    for (const tr of localMatches) pushUnique(tr);

    const liveSourceCount =
      ytResult.tracks.length + scResult.tracks.length + iaResult.tracks.length;
    const filteredOutCount =
      ytResult.filteredOutCount + scResult.filteredOutCount + iaResult.filteredOutCount;

    return {
      tracks: merged,
      sanitizedQuery,
      correctedQuery: ytResult.correctedQuery,
      blockedTermsRemoved,
      liveSourceCount,
      filteredOutCount,
      page: safePage,
      hasMore: safePage < 4 && liveSourceCount >= 8,
    };
  }

  throw new Error('Live search unavailable');
}

/**
 * Fetches vocal-only search autocomplete suggestions on both Web and native Android APK.
 */
export async function fetchUniversalSuggestions(query: string): Promise<string[]> {
  const rawQ = query.trim().slice(0, 100);
  if (rawQ.length < 2) return [];

  if (!isCapacitorNative()) {
    try {
      const res = await fetch(`/api/suggest?q=${encodeURIComponent(rawQ)}`);
      if (res.ok) {
        const data = (await res.json()) as { suggestions?: string[] };
        return Array.isArray(data.suggestions) ? data.suggestions : [];
      }
    } catch {
      return [];
    }
    return [];
  }

  try {
    const isArabic = /[\u0600-\u06FF]/.test(rawQ);
    const suffix = isArabic ? ' بدون موسيقى' : ' vocals only';
    const qWithSuffix =
      /بدون\s*موسيق[ىي]|vocals?\s*only|no\s*music/i.test(rawQ) ? rawQ : `${rawQ}${suffix}`;

    const [r1, r2] = await Promise.all([
      CapacitorHttp.get({
        url: `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(qWithSuffix)}`,
      }),
      CapacitorHttp.get({
        url: `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(rawQ)}`,
      }),
    ]);

    const p1 = safeParseJson<unknown[]>(r1.data);
    const p2 = safeParseJson<unknown[]>(r2.data);
    const list1 = Array.isArray(p1?.[1]) ? (p1[1] as string[]) : [];
    const list2 = Array.isArray(p2?.[1]) ? (p2[1] as string[]) : [];
    const combined = [...list1, ...list2.map((item) => buildUniversalVocalSearchTerm(item, 'all'))];

    const unique: string[] = [];
    for (const item of combined) {
      if (typeof item !== 'string') continue;
      const clean = item.trim();
      if (!clean || detectBlockedMusicalTerms(clean).length > 0) continue;
      if (!unique.includes(clean)) unique.push(clean);
      if (unique.length >= 6) break;
    }
    return unique;
  } catch {
    return [];
  }
}

/**
 * Downloads an Internet Archive audio file directly on native Android APK via CapacitorHttp.
 */
export async function fetchArchiveBlobDirect(remoteUrl: string): Promise<Blob | null> {
  if (!isCapacitorNative()) return null;
  try {
    const parsed = new URL(remoteUrl);
    if (parsed.protocol !== 'https:' || !ALLOWED_ARCHIVE_HOST.test(parsed.hostname)) {
      return null;
    }

    const res = await CapacitorHttp.get({
      url: parsed.toString(),
      responseType: 'blob',
    });
    if (res.status < 200 || res.status >= 300 || typeof res.data !== 'string') return null;

    const mimeType = parsed.pathname.toLowerCase().endsWith('.ogg')
      ? 'audio/ogg'
      : parsed.pathname.toLowerCase().endsWith('.m4a')
      ? 'audio/mp4'
      : 'audio/mpeg';

    const binary = atob(res.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    return blob.size > 1024 ? blob : null;
  } catch {
    return null;
  }
}
