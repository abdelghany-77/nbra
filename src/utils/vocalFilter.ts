import type {
  DownloadFormat,
  DurationBucket,
  SearchSortOption,
  SearchSourceFilter,
  TrackCategory,
  VocalPurityLevel,
  VocalTrack,
} from '../types/audio';

/**
 * Phrases that explicitly indicate music-free / vocal-only content.
 * These are stripped BEFORE scanning for blocked musical terms so that
 * "بدون موسيقى" or "without music" is never falsely flagged.
 */
const SAFE_NEGATION_PHRASES: RegExp[] = [
  /بدون\s*موسيقي/gi,
  /بدون\s*موسيقى/gi,
  /بلا\s*موسيقى/gi,
  /بلا\s*موسيقي/gi,
  /دون\s*موسيقى/gi,
  /دون\s*موسيقي/gi,
  /من\s*غير\s*موسيق[ىي]/gi,
  /بدون\s*ايقاع/gi,
  /بدون\s*إيقاع/gi,
  /بدون\s*معازف/gi,
  /بدون\s*عزف/gi,
  /بدون\s*لحن/gi,
  /بدون\s*أ?لحان/gi,
  /بدون\s*دق/gi,
  /سحب\s*(?:ال)?موسيق[ىي]/gi,
  /فوكال\s*فقط/gi,
  /غناء\s*فقط/gi,
  /بصوت\s*فقط/gi,
  /صوت\s*بس/gi,
  /خالي\s*من\s*الموسيقى/gi,
  /خالية\s*من\s*الموسيقى/gi,
  /صوت\s*فقط/gi,
  /نسخة\s*صوتية/gi,
  /نسخه\s*صوتيه/gi,
  /\bwithout\s+music\b/gi,
  /\bno\s+music\b/gi,
  /\bmusic[\s-]*free\b/gi,
  /\bnon[\s-]*musical\b/gi,
  /\bvocals?\s+only\b/gi,
  /\bonly\s+vocals?\b/gi,
  /\bisolated\s+vocals?\b/gi,
  /\braw\s+vocals?\b/gi,
  /\bstripped\s+vocals?\b/gi,
  /\bvocal\s+stem\b/gi,
  /\bvocal\s+cover\b/gi,
  /\bvoice\s+cover\b/gi,
  /\bclean\s+vocals?\b/gi,
  /\bvoice\s+only\b/gi,
  /\bno\s+instruments?\b/gi,
  /\bwithout\s+instruments?\b/gi,
  /\bno\s+beats?\b/gi,
];

/**
 * Blocked terms representing musical instruments, beats, or official music videos.
 * Any track containing these (outside explicit negations) is rejected by the strict vocal guard.
 */
const BLOCKED_MUSICAL_TERMS: Array<{ term: string; pattern: RegExp }> = [
  { term: 'بالموسيقى', pattern: /بالموسيق[ىي]/i },
  { term: 'موسيقى', pattern: /(?:^|[\s,._()-])موسيق[ىي](?:$|[\s,._()-])/i },
  { term: 'عزف', pattern: /(?:^|[\s,._()-])عزف(?:$|[\s,._()-])/i },
  { term: 'عود', pattern: /(?:^|[\s,._()-])(?:عود|العود)(?:$|[\s,._()-])/i },
  { term: 'بيانو', pattern: /بيانو/i },
  { term: 'جيتار', pattern: /جيتار|غيتار/i },
  { term: 'كمان', pattern: /(?:^|[\s,._()-])(?:كمان|الكمان)(?:$|[\s,._()-])/i },
  { term: 'درامز', pattern: /درامز|طبول/i },
  { term: 'اورج', pattern: /اورج|أورج/i },
  { term: 'ريمكس', pattern: /ريمكس|ريميكس/i },
  { term: 'فيديو كليب', pattern: /فيديو\s*كليب|الكليب\s*الرسمي/i },
  { term: 'official music video', pattern: /\bofficial\s+music\s+video\b|\bmusic\s+video\b/i },
  { term: 'instrumental', pattern: /\binstrumental\b/i },
  { term: 'orchestra', pattern: /\borchestra(?:l)?\b/i },
  { term: 'piano', pattern: /\bpiano\b/i },
  { term: 'guitar', pattern: /\bguitar\b/i },
  { term: 'violin', pattern: /\bviolin\b/i },
  { term: 'drums', pattern: /\bdrums?\b/i },
  { term: 'remix', pattern: /\bremix\b/i },
  { term: 'edm', pattern: /\bedm\b/i },
  { term: 'trap', pattern: /\btrap\s*beat\b|\btrap\b/i },
  { term: 'karaoke', pattern: /\bkaraoke\b/i },
  { term: 'synthwave', pattern: /\bsynthwave\b/i },
  { term: 'dj mix', pattern: /\bdj\s*mix\b|\bclub\s*mix\b/i },
  { term: 'music version', pattern: /\bmusic\s+version\b|\bwith\s+music\b/i },
];

const POSITIVE_VOCAL_SIGNALS: RegExp[] = [
  /بدون\s*موسيق[ىي]/i,
  /بلا\s*موسيق[ىي]/i,
  /دون\s*موسيق[ىي]/i,
  /من\s*غير\s*موسيق[ىي]/i,
  /بدون\s*ايقاع|بدون\s*إيقاع|بدون\s*معازف|بدون\s*عزف/i,
  /بدون\s*لحن|بدون\s*أ?لحان|بدون\s*دق/i,
  /سحب\s*(?:ال)?موسيق[ىي]/i,
  /فوكال\s*فقط|غناء\s*فقط|بصوت\s*فقط|صوت\s*بس/i,
  /صوت\s*فقط|نسخة\s*صوتية|نسخه\s*صوتيه|صوت\s*صافي/i,
  /أكابيلا|اكابيلا/i,
  /نشيد|أناشيد|اناشيد/i,
  /مؤثرات\s*بشرية|صوت\s*بشري|كورال/i,
  /شعر|قصيدة|إلقاء/i,
  /\bacapella\b|\ba\s*cappella\b|\bacapella\s+version\b/i,
  /\bvocals?\s*only\b|\bonly\s+vocals?\b|\bvoice\s*only\b/i,
  /\bisolated\s+vocals?\b|\braw\s+vocals?\b|\bstripped\s+vocals?\b/i,
  /\bvocal\s+stem\b|\bvocal\s+cover\b|\bvoice\s+cover\b|\bclean\s+vocals?\b/i,
  /\bnasheed\b|\banasheed\b/i,
  /\bno\s*music\b|\bwithout\s*music\b|\bmusic[\s-]*free\b|\bno\s+beats?\b/i,
  /\bchant\b|\bchoir\b|\bspoken\s*word\b/i,
];

const CHORUS_SIGNALS: RegExp[] = [
  /كورال|أكابيلا|اكابيلا|مؤثرات\s*بشرية/i,
  /\bacapella\b|\ba\s*cappella\b|\bchoir\b|\bchorus\b|\bharmony\b/i,
];

const POETRY_SIGNALS: RegExp[] = [
  /قصيدة|شعر|إلقاء|القاء|خاطرة/i,
  /\bpoetry\b|\bpoem\b|\bspoken\b|\brecitation\b/i,
];

/**
 * Normalizes Arabic diacritics, hamza variants, ta-marbuta, and alif-maqsura
 * for typo-tolerant matching across Arabic queries and track titles.
 */
export function normalizeArabicText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip tashkeel & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) edit distance for smart typo tolerance.
 * Treats adjacent character transpositions (e.g. "رمضنا" <-> "رمضان") as 1 edit.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = best;
    }
  }
  return dp[m][n];
}

/**
 * Returns true if a query token matches a word in text directly or within 1-2 typo edits.
 */
export function fuzzyTokenMatchesText(token: string, normalizedHaystack: string): boolean {
  const normToken = normalizeArabicText(token);
  if (!normToken) return true;
  if (normalizedHaystack.includes(normToken)) return true;
  if (normToken.length < 3) return false;

  const maxEdits = normToken.length >= 6 ? 2 : 1;
  const words = normalizedHaystack.split(/[\s\-_|()[\].,/،]+/);
  for (const w of words) {
    if (!w || Math.abs(w.length - normToken.length) > maxEdits) continue;
    if (levenshteinDistance(normToken, w) <= maxEdits) {
      return true;
    }
  }
  return false;
}

const MATCH_STOPWORDS = new Set([
  'بدون',
  'موسيقي',
  'موسيقه',
  'بلا',
  'من',
  'غير',
  'صوت',
  'فقط',
  'نسخه',
  'صوتيه',
  'اغنيه',
  'نشيد',
  'انشوده',
  'اكابيلا',
  'كامل',
  'كامله',
  'الحقوق',
  'without',
  'music',
  'vocals',
  'vocal',
  'only',
  'acapella',
  'cover',
  'audio',
  'mp3',
  'kbps',
  '128',
  '256',
  '320',
  'feat',
  'ft',
  'the',
  'and',
]);

function extractMeaningfulTokens(text: string): string[] {
  const norm = normalizeArabicText(text);
  const raw = norm.split(/[\s\-_|()[\].,/،:"'!?]+/).filter(Boolean);
  return Array.from(
    new Set(raw.filter((t) => t.length >= 2 && !MATCH_STOPWORDS.has(t)))
  );
}

/**
 * Computes how many meaningful tokens from a requested song query appear in a candidate track.
 */
export function scoreTrackRelevance(
  requestedQuery: string,
  candidateTitle: string,
  candidateArtist = ''
): { matched: number; total: number; ratio: number } {
  const tokens = extractMeaningfulTokens(requestedQuery);
  if (tokens.length === 0) return { matched: 1, total: 1, ratio: 1 };
  const haystack = normalizeArabicText(`${candidateTitle} ${candidateArtist}`);
  let matched = 0;
  for (const tok of tokens) {
    if (fuzzyTokenMatchesText(tok, haystack)) {
      matched += 1;
    }
  }
  return { matched, total: tokens.length, ratio: matched / tokens.length };
}

/**
 * Cleans noisy YouTube/SoundCloud track titles (stripping emojis, brackets, bitrate tags,
 * "بدون موسيقى" suffixes, and splitting bilingual `|` titles into focused search queries)
 * so SoundCloud fallback matching finds the exact song reliably.
 */
export function extractCleanSongSearchCandidates(title: string, artist = ''): string[] {
  const cleanSegment = (raw: string): string =>
    raw
      .normalize('NFKC')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, ' ')
      .replace(
        /(?:بدون\s*موسيق[ىي]|بلا\s*موسيق[ىي]|من\s*غير\s*موسيق[ىي]|بدون\s*[إا]يقاع|سحب\s*(?:ال)?موسيق[ىي]|غناء\s*فقط|نسخ[ةه]\s*صوتي[ةه]|صوت\s*فقط|فوكال\s*فقط|أ?كابيلا|vocals?\s+only|without\s+music|no\s+music|acapella|official\s+(?:audio|video|lyric\s+video)?|lyrics?|arabic|english|128\s*kbps|256\s*kbps|320\s*kbps|\bhq\b|\bhd\b|\.mp3|\.m4a)/gi,
        ' '
      )
      .replace(/[|_•·~—–-]+/g, ' ')
      .replace(/[()[\]{}"'«»]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const rawParts = title
    .split(/[|¦/\\]+/)
    .map((p) => cleanSegment(p))
    .filter((p) => p.length >= 2);

  const fullCleaned = cleanSegment(title);
  const candidates: string[] = [];
  const pushUnique = (val: string) => {
    const trimmed = val.replace(/\s+/g, ' ').trim();
    if (trimmed.length < 2) return;
    if (!candidates.some((c) => normalizeArabicText(c) === normalizeArabicText(trimmed))) {
      candidates.push(trimmed);
    }
  };

  // Prefer Arabic segments first (for Arabic titles), then English segments, then full title
  const arabicParts = rawParts.filter((p) => /[\u0600-\u06FF]/.test(p));
  const latinParts = rawParts.filter((p) => !/[\u0600-\u06FF]/.test(p));
  for (const p of arabicParts) pushUnique(p);
  for (const p of latinParts) pushUnique(p);
  if (fullCleaned) pushUnique(fullCleaned);

  // If the title itself is very short (1-2 words) and artist is not a generic studio/no-music channel name, append artist
  const cleanedArtist = cleanSegment(artist).replace(
    /\b(?:studio|official|channel|records|music|tv|tube|قناة|استوديو|ستوديو|الرسمية)\b/gi,
    ''
  ).trim();
  if (
    cleanedArtist.length >= 2 &&
    candidates[0] &&
    extractMeaningfulTokens(candidates[0]).length <= 2 &&
    !normalizeArabicText(candidates[0]).includes(normalizeArabicText(cleanedArtist))
  ) {
    pushUnique(`${candidates[0]} ${cleanedArtist}`);
  }

  return candidates.slice(0, 4);
}

/**
 * Strictly validates that a candidate downloadable track represents the same requested song
 * (prevents matching an unrelated song that happens to share one common word, while handling
 * bilingual YouTube titles like "Maher Zain - Mawlaya | ماهر زين - مولاي").
 */
export function doesTrackMatchRequestedSong(
  requestedTitle: string,
  candidateTitle: string,
  candidateArtist = ''
): boolean {
  const segments = extractCleanSongSearchCandidates(requestedTitle);
  const toCheck = segments.length > 0 ? segments : [requestedTitle];

  for (const seg of toCheck) {
    const { matched, total, ratio } = scoreTrackRelevance(
      seg,
      candidateTitle,
      candidateArtist
    );
    if (total === 0) continue;
    if (total === 1 && matched === 1) return true;
    if (total === 2 && matched === 2) return true;
    if (total >= 3 && matched >= 2 && ratio >= 0.55) return true;
  }

  return false;
}

/**
 * Constructs a SnapTube-style universal music-free search phrase for YouTube / SoundCloud
 * by automatically appending "بدون موسيقى" (Arabic) or "vocals only no music" (English)
 * unless already present.
 */
export function buildUniversalVocalSearchTerm(
  sanitizedQuery: string,
  purity: VocalPurityLevel | 'all' = 'all'
): string {
  const core = sanitizedQuery.trim();
  const isArabic = /[\u0600-\u06FF]/.test(core);

  if (!core) {
    if (purity === 'spoken-poetry') return 'قصائد شعرية بدون موسيقى';
    if (purity === 'vocal-chorus') return 'أكابيلا بدون موسيقى';
    return 'أغاني وأناشيد بدون موسيقى';
  }

  const alreadyHasNoMusic =
    /بدون\s*موسيق[ىي]|بلا\s*موسيق[ىي]|no\s*music|without\s*music|vocals?\s*only|acapella/i.test(
      core
    );

  if (alreadyHasNoMusic) {
    return core;
  }

  if (isArabic) {
    if (purity === 'vocal-chorus') return `${core} أكابيلا بدون موسيقى`;
    if (purity === 'spoken-poetry') return `${core} إلقاء بدون موسيقى`;
    return `${core} بدون موسيقى`;
  }

  if (purity === 'vocal-chorus') return `${core} acapella vocals only`;
  if (purity === 'spoken-poetry') return `${core} spoken word no music`;
  return `${core} vocals only without music`;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripNegations(text: string): string {
  let cleaned = text;
  for (const regex of SAFE_NEGATION_PHRASES) {
    cleaned = cleaned.replace(regex, ' ');
  }
  return cleaned;
}

/**
 * Detects any musical/instrumental terms (plus optional custom user-blocked keywords)
 * while respecting explicit "without music / بدون موسيقى" negations.
 */
export function detectBlockedMusicalTerms(
  text: string,
  extraBlockedTerms: string[] = []
): string[] {
  if (!text || !text.trim()) return [];
  const withoutNegations = stripNegations(text);
  const found: string[] = [];

  for (const entry of BLOCKED_MUSICAL_TERMS) {
    if (entry.pattern.test(withoutNegations)) {
      found.push(entry.term);
    }
  }

  for (const rawCustom of extraBlockedTerms) {
    const custom = rawCustom.trim();
    if (!custom || found.includes(custom)) continue;
    const isAscii = /^[a-z0-9\s-]+$/i.test(custom);
    const rx = isAscii
      ? new RegExp(`\\b${escapeRegExp(custom)}\\b`, 'i')
      : new RegExp(escapeRegExp(custom), 'i');
    if (rx.test(withoutNegations)) {
      found.push(custom);
    }
  }

  return found;
}

export interface SanitizedVocalSearch {
  sanitizedQuery: string;
  universalQuery: string;
  archiveQuery: string;
  blockedTermsRemoved: string[];
}

/**
 * Sanitizes a user search query by stripping blocked musical/instrument keywords
 * and constructing strict vocal-only queries for YouTube, SoundCloud, and Archive.org.
 */
export function buildStrictVocalQuery(
  rawQuery: string,
  purity: VocalPurityLevel | 'all' = 'all',
  extraBlockedTerms: string[] = []
): SanitizedVocalSearch {
  const trimmed = rawQuery.trim().slice(0, 120);
  const blockedTermsRemoved = detectBlockedMusicalTerms(trimmed, extraBlockedTerms);

  let cleaned = trimmed;
  if (blockedTermsRemoved.length > 0) {
    const placeholders: string[] = [];
    let masked = cleaned;
    for (const regex of SAFE_NEGATION_PHRASES) {
      masked = masked.replace(regex, (match) => {
        const idx = placeholders.push(match) - 1;
        return `__SAFE_${idx}__`;
      });
    }
    for (const entry of BLOCKED_MUSICAL_TERMS) {
      masked = masked.replace(entry.pattern, ' ');
    }
    for (const custom of extraBlockedTerms) {
      const c = custom.trim();
      if (!c) continue;
      masked = masked.replace(new RegExp(escapeRegExp(c), 'gi'), ' ');
    }
    cleaned = masked
      .replace(/__SAFE_(\d+)__/g, (_, i) => placeholders[Number(i)] ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const universalQuery = buildUniversalVocalSearchTerm(cleaned, purity);

  const purityClause =
    purity === 'spoken-poetry'
      ? '(poetry OR poem OR spoken OR شعر OR قصيدة)'
      : purity === 'vocal-chorus'
      ? '(acapella OR "a cappella" OR choir OR nasheed OR أكابيلا)'
      : '(nasheed OR "vocals only" OR "no music" OR acapella OR "بدون موسيقى")';

  const customExclusions = extraBlockedTerms
    .map((term) => term.trim().replace(/[()":*\\]/g, ''))
    .filter((term) => term.length >= 2)
    .slice(0, 8)
    .map((term) => `NOT "${term}"`)
    .join(' ');

  const exclusionClause = [
    'NOT instrumental NOT piano NOT guitar NOT remix NOT orchestra NOT drums NOT karaoke',
    customExclusions,
  ]
    .filter(Boolean)
    .join(' ');

  const safeCore = cleaned.replace(/[()":*\\]/g, ' ').trim();
  const archiveQuery = safeCore
    ? `(${safeCore}) AND ${purityClause} AND mediatype:(audio) ${exclusionClause}`
    : `${purityClause} AND mediatype:(audio) ${exclusionClause}`;

  return {
    sanitizedQuery: cleaned,
    universalQuery,
    archiveQuery,
    blockedTermsRemoved,
  };
}

export interface VocalPurityVerdict {
  allowed: boolean;
  purity: VocalPurityLevel;
  reason: string;
}

/**
 * Evaluates a candidate track title/description/tags to enforce zero-music policy.
 * Rejects tracks containing musical instrument cues or lacking vocal safety when ambiguous.
 */
export function evaluateVocalPurity(
  candidate: {
    title: string;
    description?: string;
    artist?: string;
    tags?: string[];
  },
  extraBlockedTerms: string[] = []
): VocalPurityVerdict {
  const combined = [
    candidate.title,
    candidate.artist ?? '',
    candidate.description ?? '',
    ...(candidate.tags ?? []),
  ].join(' ');

  const blocked = detectBlockedMusicalTerms(combined, extraBlockedTerms);
  if (blocked.length > 0) {
    return {
      allowed: false,
      purity: 'pure-vocal',
      reason: `Rejected musical cue: ${blocked.join(', ')}`,
    };
  }

  const hasPositiveVocalSignal = POSITIVE_VOCAL_SIGNALS.some((rx) => rx.test(combined));
  if (!hasPositiveVocalSignal) {
    return {
      allowed: false,
      purity: 'pure-vocal',
      reason: 'Missing explicit vocal-only / no-music verification signal',
    };
  }

  if (POETRY_SIGNALS.some((rx) => rx.test(combined))) {
    return {
      allowed: true,
      purity: 'spoken-poetry',
      reason: 'Verified spoken poetry / pure voice',
    };
  }

  if (CHORUS_SIGNALS.some((rx) => rx.test(combined))) {
    return {
      allowed: true,
      purity: 'vocal-chorus',
      reason: 'Verified acapella / human vocal harmony',
    };
  }

  return {
    allowed: true,
    purity: 'pure-vocal',
    reason: 'Verified pure vocal without music',
  };
}

export interface TrackFilterOptions {
  query?: string;
  purity?: VocalPurityLevel | 'all';
  category?: TrackCategory | 'all';
  language?: 'all' | 'ar' | 'en';
  durationBucket?: DurationBucket;
  sourceFilter?: SearchSourceFilter;
  sortBy?: SearchSortOption;
  downloadedIds?: Set<string>;
  extraBlockedTerms?: string[];
}

function matchesDurationBucket(durationSec: number, bucket: DurationBucket): boolean {
  switch (bucket) {
    case 'short':
      return durationSec < 195;
    case 'medium':
      return durationSec >= 195 && durationSec <= 230;
    case 'long':
      return durationSec > 230;
    default:
      return true;
  }
}

/**
 * Client-side multi-dimensional deterministic vocal track filtering & sorting.
 */
export function filterVocalTracks(
  tracks: VocalTrack[],
  options: TrackFilterOptions
): VocalTrack[] {
  const {
    query = '',
    purity = 'all',
    category = 'all',
    language = 'all',
    durationBucket = 'all',
    sourceFilter = 'all',
    sortBy = 'relevance',
    downloadedIds,
    extraBlockedTerms = [],
  } = options;

  const normalizedQuery = normalizeArabicText(query);
  const tokens = normalizedQuery
    .split(/\s+/)
    .filter(
      (t) =>
        t.length > 0 &&
        !['بدون', 'موسيقي', 'موسيقى', 'no', 'music', 'without', 'بلا'].includes(t)
    );

  const filtered = tracks.filter((track) => {
    if (purity !== 'all' && track.purity !== purity) {
      return false;
    }
    if (category !== 'all' && track.category !== category) {
      return false;
    }
    if (language !== 'all' && track.language !== language) {
      return false;
    }
    if (!matchesDurationBucket(track.durationSec, durationBucket)) {
      return false;
    }
    if (sourceFilter === 'offline-only') {
      if (!downloadedIds || !downloadedIds.has(track.id)) return false;
    } else if (sourceFilter !== 'all' && track.source !== sourceFilter) {
      return false;
    }

    // Always enforce custom user exclusions against track text
    if (extraBlockedTerms.length > 0) {
      const fullText = `${track.title} ${track.titleEn ?? ''} ${track.artist} ${track.album} ${track.verifiedReason}`;
      if (detectBlockedMusicalTerms(fullText, extraBlockedTerms).length > 0) {
        return false;
      }
    }

    if (tokens.length === 0) {
      return true;
    }

    const haystack = normalizeArabicText(
      [
        track.title,
        track.titleEn ?? '',
        track.artist,
        track.artistEn ?? '',
        track.album,
        track.verifiedReason,
      ].join(' ')
    );

    return tokens.every((token) => fuzzyTokenMatchesText(token, haystack));
  });

  if (sortBy === 'relevance') {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'duration-asc':
        return a.durationSec - b.durationSec;
      case 'duration-desc':
        return b.durationSec - a.durationSec;
      case 'bitrate-desc':
        return b.bitrateKbps - a.bitrateKbps;
      case 'offline-first': {
        const aSaved = downloadedIds?.has(a.id) ? 1 : 0;
        const bSaved = downloadedIds?.has(b.id) ? 1 : 0;
        return bSaved - aSaved;
      }
      default:
        return 0;
    }
  });
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function estimateDownloadSize(durationSec: number, format: DownloadFormat): number {
  const safeDuration = Math.max(10, durationSec);
  switch (format) {
    case 'mp3-320':
      return Math.round((safeDuration * 320 * 1000) / 8);
    case 'mp3-128':
      return Math.round((safeDuration * 128 * 1000) / 8);
    case 'wav-pure':
      return Math.round(safeDuration * 22050 * 2);
  }
}

export function sanitizeFilename(name: string, ext: string): string {
  const base = name
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 80)
    .trim();
  return `${base || 'sada_safi_vocal'}.${ext}`;
}
