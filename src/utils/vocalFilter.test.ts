import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStrictVocalQuery,
  detectBlockedMusicalTerms,
  doesTrackMatchRequestedSong,
  estimateDownloadSize,
  evaluateVocalPurity,
  extractCleanSongSearchCandidates,
  filterVocalTracks,
  formatDuration,
  formatFileSize,
  sanitizeFilename,
} from './vocalFilter';
import type { VocalTrack } from '../types/audio';

test('detectBlockedMusicalTerms allows explicit Arabic and English music-free phrases', () => {
  assert.deepEqual(detectBlockedMusicalTerms('نشيد رمضان بدون موسيقى'), []);
  assert.deepEqual(
    detectBlockedMusicalTerms('Maher Zain Rahmatun LilAlameen vocals only without music'),
    []
  );
  assert.deepEqual(detectBlockedMusicalTerms('أكابيلا صوت بشري بلا موسيقى وبدون إيقاع'), []);
});

test('detectBlockedMusicalTerms catches Arabic and English musical instruments and custom terms', () => {
  const arBlocked = detectBlockedMusicalTerms('أغنية بالموسيقى مع عزف عود وبيانو');
  assert.ok(arBlocked.includes('بالموسيقى'));
  assert.ok(arBlocked.includes('عزف'));
  assert.ok(arBlocked.includes('عود'));
  assert.ok(arBlocked.includes('بيانو'));

  const enBlocked = detectBlockedMusicalTerms('Summer Vibes Piano Instrumental Remix');
  assert.ok(enBlocked.includes('piano'));
  assert.ok(enBlocked.includes('instrumental'));
  assert.ok(enBlocked.includes('remix'));

  const customBlocked = detectBlockedMusicalTerms('Vocal Nasheed with Beatbox and دف', [
    'beatbox',
    'دف',
  ]);
  assert.ok(customBlocked.includes('beatbox'));
  assert.ok(customBlocked.includes('دف'));
});

test('buildStrictVocalQuery strips musical and custom terms while preserving vocal intent', () => {
  const res = buildStrictVocalQuery('رمضان بيانو ريمكس بدون موسيقى', 'pure-vocal', ['beatbox']);
  assert.ok(res.blockedTermsRemoved.includes('بيانو'));
  assert.ok(res.blockedTermsRemoved.includes('ريمكس'));
  assert.ok(res.sanitizedQuery.includes('رمضان'));
  assert.ok(res.sanitizedQuery.includes('بدون موسيقى'));
  assert.ok(res.archiveQuery.includes('NOT instrumental'));
  assert.ok(res.archiveQuery.includes('NOT "beatbox"'));
});

test('evaluateVocalPurity accepts verified vocal-only tracks and rejects musical tracks', () => {
  const okPure = evaluateVocalPurity({
    title: 'رحمة للعالمين — بدون موسيقى',
    artist: 'ماهر زين',
  });
  assert.equal(okPure.allowed, true);
  assert.equal(okPure.purity, 'pure-vocal');

  const okChorus = evaluateVocalPurity({
    title: 'Harmony of Dawn (Acapella Choir)',
    description: 'Vocals only human chorus',
  });
  assert.equal(okChorus.allowed, true);
  assert.equal(okChorus.purity, 'vocal-chorus');

  const okPoetry = evaluateVocalPurity({
    title: 'قصيدة البردة — إلقاء صوتي بدون موسيقى',
  });
  assert.equal(okPoetry.allowed, true);
  assert.equal(okPoetry.purity, 'spoken-poetry');

  const rejectedMusic = evaluateVocalPurity({
    title: 'Nasheed Guitar Acoustic Version',
  });
  assert.equal(rejectedMusic.allowed, false);

  const rejectedCustom = evaluateVocalPurity(
    { title: 'Nasheed Acapella with Beatbox' },
    ['beatbox']
  );
  assert.equal(rejectedCustom.allowed, false);
});

test('filterVocalTracks supports purity, language, duration, offline-only, custom exclusions, and sorting', () => {
  const sample: VocalTrack[] = [
    {
      id: '1',
      title: 'طلع البدر علينا',
      artist: 'مشاري العفاسي',
      album: 'أناشيد صافية',
      durationSec: 185,
      purity: 'pure-vocal',
      category: 'nasheed',
      source: 'catalog',
      coverUrl: '/cover.jpg',
      bitrateKbps: 320,
      language: 'ar',
      verifiedReason: 'صوت بشري صافي بدون موسيقى',
    },
    {
      id: '2',
      title: 'Dawn Acapella',
      artist: 'Sada Choir',
      album: 'Harmonies',
      durationSec: 250,
      purity: 'vocal-chorus',
      category: 'acapella',
      source: 'archive',
      coverUrl: '/cover.jpg',
      bitrateKbps: 192,
      language: 'en',
      verifiedReason: 'Acapella vocals only',
    },
  ];

  assert.equal(filterVocalTracks(sample, { purity: 'pure-vocal' }).length, 1);
  assert.equal(filterVocalTracks(sample, { language: 'en' }).length, 1);
  assert.equal(filterVocalTracks(sample, { durationBucket: 'short' }).length, 1);
  assert.equal(filterVocalTracks(sample, { durationBucket: 'long' }).length, 1);
  assert.equal(
    filterVocalTracks(sample, {
      sourceFilter: 'offline-only',
      downloadedIds: new Set(['2']),
    }).length,
    1
  );

  const sortedByDuration = filterVocalTracks(sample, { sortBy: 'duration-desc' });
  assert.equal(sortedByDuration[0].id, '2');

  const sortedOfflineFirst = filterVocalTracks(sample, {
    sortBy: 'offline-first',
    downloadedIds: new Set(['2']),
  });
  assert.equal(sortedOfflineFirst[0].id, '2');
});

test('formatters compute duration, file size, and safe filenames accurately', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(245), '4:05');
  assert.equal(formatFileSize(512 * 1024), '512 KB');
  assert.equal(formatFileSize(3.5 * 1024 * 1024), '3.5 MB');
  assert.ok(estimateDownloadSize(180, 'mp3-320') > estimateDownloadSize(180, 'mp3-128'));
  assert.equal(sanitizeFilename('نشيد: الفجر / صافي?', 'wav'), 'نشيد_الفجر_صافي.wav');
});

test('universal vocal query builder and fuzzy Arabic typo matching work accurately', () => {
  const universal = buildStrictVocalQuery('كلام فرسان ويجز', 'all');
  assert.equal(universal.universalQuery, 'كلام فرسان ويجز بدون موسيقى');

  const officialMusicVideo = evaluateVocalPurity({
    title: 'Wegz & Mohamed Mounir – Kalam Forsan (Official Music Video)',
  });
  assert.equal(officialMusicVideo.allowed, false);

  const vocalVersion = evaluateVocalPurity({
    title: 'محمد منير وويجز - كلام فرسان (بدون موسيقي)',
  });
  assert.equal(vocalVersion.allowed, true);

  const sample: VocalTrack[] = [
    {
      id: 't1',
      title: 'رمضان تجلى وابتسم (بدون موسيقى)',
      artist: 'يوسف الحارثي',
      album: 'ليالي',
      durationSec: 204,
      purity: 'pure-vocal',
      category: 'ramadan',
      source: 'catalog',
      coverUrl: '/c.jpg',
      bitrateKbps: 320,
      language: 'ar',
      verifiedReason: 'صوت صافي بدون موسيقى',
    },
  ];
  // Misspelled Arabic query "رمضنا" still matches "رمضان" via fuzzy Levenshtein matching
  assert.equal(filterVocalTracks(sample, { query: 'رمضنا' }).length, 1);

  // Strict song matcher rejects unrelated songs sharing only one word ("كلام")
  assert.equal(
    doesTrackMatchRequestedSong(
      'محمد منير وويجز - كلام فرسان (بدون موسيقى)',
      'كلام عنيه - شرين - بدون موسيقى'
    ),
    false
  );
  assert.equal(
    doesTrackMatchRequestedSong(
      'محمد منير وويجز - كلام فرسان (بدون موسيقى)',
      'كلام فرسان ويجز ومحمد منير بدون موسيقى'
    ),
    true
  );

  // Expanded Arabic & English vocal-only phrasings are accepted
  assert.equal(evaluateVocalPurity({ title: 'عمرو دياب - تملي معاك بدون لحن' }).allowed, true);
  assert.equal(evaluateVocalPurity({ title: 'ويجز - سحب موسيقى' }).allowed, true);
  assert.equal(evaluateVocalPurity({ title: 'غناء فقط - يا طيبة' }).allowed, true);
  assert.equal(evaluateVocalPurity({ title: 'Track Name - Isolated Vocals' }).allowed, true);
  assert.equal(evaluateVocalPurity({ title: 'Song Title (Raw Vocals No Beats)' }).allowed, true);
});

test('extractCleanSongSearchCandidates cleans bilingual YouTube titles for accurate fallback matching', () => {
  const candidates = extractCleanSongSearchCandidates(
    'Maher Zain - Mawlaya (Arabic) | (ماهر زين - مولاي بدون موسيقى)',
    'Awakening Music Official'
  );
  assert.ok(candidates.some((c) => c.includes('ماهر زين') && c.includes('مولاي')));
  assert.ok(candidates.some((c) => c.toLowerCase().includes('maher zain') && c.toLowerCase().includes('mawlaya')));

  // Bilingual YouTube title matches Arabic SoundCloud title cleanly
  assert.equal(
    doesTrackMatchRequestedSong(
      'Maher Zain - Mawlaya (Arabic) | (ماهر زين - مولاي بدون موسيقى)',
      'ماهر زين مولاي بدون موسيقى',
      'Maher Zain Fans'
    ),
    true
  );

  // Fancy unicode uploader name does not pollute candidate queries
  const wegzCandidates = extractCleanSongSearchCandidates(
    'كلام فرسان | نسخة صوتية ويجز و محمد منير 🎙️ بدون موسيقى',
    '𝕄𝕒𝕙𝕞𝕠𝕦𝕕 𝔼𝕝 𝔸𝕓𝕐𝕒𝔻 𝕊𝕋𝕌𝔻𝕀𝕆'
  );
  assert.ok(wegzCandidates.length >= 1);
  assert.ok(!wegzCandidates.join(' ').toLowerCase().includes('studio'));
});
