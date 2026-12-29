import type { AppLanguage, VocalPurityLevel } from '../types/audio';

export function getPurityLabel(purity: VocalPurityLevel, lang: AppLanguage): string {
  if (lang === 'en') {
    switch (purity) {
      case 'pure-vocal':
        return 'Pure Vocal 100%';
      case 'vocal-chorus':
        return 'Human Acapella';
      case 'spoken-poetry':
        return 'Spoken Poetry';
    }
  }
  switch (purity) {
    case 'pure-vocal':
      return 'صوت صافي 100%';
    case 'vocal-chorus':
      return 'أكابيلا وكورال بشري';
    case 'spoken-poetry':
      return 'شعر وإلقاء نقي';
  }
}

export const COPY = {
  ar: {
    brand: 'نَبْرَة',
    navDiscover: 'استكشف',
    navSearch: 'بحث صافي',
    navDownloads: 'التحميلات',
    navLibrary: 'مكتبتي',
    importLocal: 'استيراد صوت محلي',
    heroTitle: 'صوتيات بشرية صافية، بلا موسيقى وبلا إنترنت',
    heroSubtitle:
      'ابحث في الأناشيد والأكابيلا والقصائد بفلتر صارم يمنع الآلات الموسيقية، وحمّل مقاطعك مباشرة على جهازك لتشغيلها بمعادل صوتي احترافي.',
    heroPlayBtn: 'تشغيل المختارات الصافية',
    heroSearchBtn: 'ابدأ البحث الصافي',
    curatedCollections: 'مجموعات صوتية مختارة',
    trendingVocals: 'مقاطع صافية بدون موسيقى',
    filterAll: 'الكل',
    filterPure: 'صوت صافي 100%',
    filterChorus: 'أكابيلا وكورال',
    filterPoetry: 'شعر وإلقاء',
    searchPlaceholder: 'ابحث عن أي أغنية أو فنان أو نشيد (سيتم جلب النسخة بدون موسيقى فقط)...',
    searchAction: 'بحث صافي',
    searchGuardTitle: 'درع البحث الصافي مفعّل',
    searchGuardBody: 'تمت تصفية كلمات موسيقية تلقائياً لضمان نتائج بدون موسيقى فقط:',
    searchLiveNote: 'بحث شامل بدون موسيقى (يوتيوب · ساوند كلاود · المكتبة)',
    searchEmpty: 'لم يتم العثور على مقاطع صوتية صافية مطابقة. جرّب كلمة بحث أخرى مثل "كلام فرسان ويجز" أو "ماهر زين".',
    downloadsTitle: 'التحميلات المحلية على الجهاز',
    downloadsSubtitle: 'جميع المقاطع المحملة محفوظة محلياً وتعمل بدون إنترنت.',
    storageUsed: 'المساحة المستخدمة محلياً',
    activeQueue: 'جاري التحميل الآن',
    offlineReady: 'متاح بدون إنترنت',
    saveToDisk: 'حفظ كملف على الجهاز',
    deleteDownload: 'حذف من الجهاز',
    downloadsEmpty: 'لا توجد مقاطع محملة بعد. اضغط على زر التحميل بجانب أي نشيد لحفظه محلياً.',
    libraryTitle: 'مكتبتي وقوائم التشغيل',
    favoritesTab: 'المفضلة',
    playlistsTab: 'قوائم التشغيل',
    localFilesTab: 'ملفات الجهاز',
    createPlaylist: 'إنشاء قائمة جديدة',
    playlistNamePlaceholder: 'اسم القائمة الصوتية...',
    addPlaylistBtn: 'إنشاء',
    noFavorites: 'لم تضف أي مقطع للمفضلة بعد.',
    noLocalFiles: 'استورد ملفات صوتية (MP3 / WAV / M4A) من جهازك لتشغيلها داخل المشغل.',
    nowPlaying: 'يعمل الآن',
    equalizer: 'المعادل الصوتي',
    lyrics: 'الكلمات',
    queue: 'قائمة الانتظار',
    downloadSheetTitle: 'تحميل محلي بدون موسيقى',
    chooseQuality: 'اختر جودة وصيغة الحفظ على الجهاز',
    confirmDownload: 'بدء التحميل المحلي',
    cancel: 'إلغاء',
    settingsTitle: 'الإعدادات وتصدير تطبيق Android APK',
    themeLabel: 'المظهر',
    themeDark: 'داكن',
    themeLight: 'فاتح',
    languageLabel: 'اللغة',
    sleepTimer: 'مؤقت النوم',
    sleepOff: 'متوقف',
    playbackSpeed: 'سرعة التشغيل',
    capacitorTitle: 'جاهز للتحويل إلى تطبيق Android APK عبر Capacitor',
    capacitorDesc:
      'تم تهيئة المشروع بملف capacitor.config.ts وربط مكتبة @capacitor/filesystem لحفظ الصوتيات في مجلد Documents/Nabra تلقائياً عند التثبيت على أندرويد.',
    downloadedBadge: 'محمّل محلياً',
  },
  en: {
    brand: 'Nabra',
    navDiscover: 'Discover',
    navSearch: 'Pure Search',
    navDownloads: 'Downloads',
    navLibrary: 'Library',
    importLocal: 'Import Local Audio',
    heroTitle: 'Pure Human Vocals, Zero Music, Offline Ready',
    heroSubtitle:
      'Search nasheeds, acapella, and spoken poetry behind a strict no-instrument guard, save audio locally to your device, and listen with a 5-band vocal equalizer.',
    heroPlayBtn: 'Play Pure Selection',
    heroSearchBtn: 'Start Pure Search',
    curatedCollections: 'Curated Vocal Collections',
    trendingVocals: 'Verified Music-Free Tracks',
    filterAll: 'All',
    filterPure: 'Pure Vocal 100%',
    filterChorus: 'Human Acapella',
    filterPoetry: 'Spoken Poetry',
    searchPlaceholder: 'Search any song, artist, or nasheed (vocals-only versions automatically)...',
    searchAction: 'Pure Search',
    searchGuardTitle: 'Strict Vocal Guard Active',
    searchGuardBody: 'Musical terms were automatically removed to keep results strictly music-free:',
    searchLiveNote: 'Universal music-free search (YouTube · SoundCloud · Studio)',
    searchEmpty: 'No verified music-free tracks matched. Try searching "Wegz", "Maher Zain", or "Acapella".',
    downloadsTitle: 'Local Device Downloads',
    downloadsSubtitle: 'All downloaded tracks are stored locally for offline playback.',
    storageUsed: 'Local Storage Used',
    activeQueue: 'Downloading Now',
    offlineReady: 'Offline Ready',
    saveToDisk: 'Save File to Device',
    deleteDownload: 'Remove Local Copy',
    downloadsEmpty: 'No local downloads yet. Tap the download button on any track to save it offline.',
    libraryTitle: 'My Library & Playlists',
    favoritesTab: 'Favorites',
    playlistsTab: 'Playlists',
    localFilesTab: 'Device Files',
    createPlaylist: 'New Playlist',
    playlistNamePlaceholder: 'Playlist name...',
    addPlaylistBtn: 'Create',
    noFavorites: 'No favorite vocal tracks yet.',
    noLocalFiles: 'Import local MP3, WAV, or M4A files from your device into the studio player.',
    nowPlaying: 'Now Playing',
    equalizer: 'Vocal Equalizer',
    lyrics: 'Lyrics',
    queue: 'Up Next',
    downloadSheetTitle: 'Download Vocal Track Locally',
    chooseQuality: 'Choose format & local quality',
    confirmDownload: 'Download to Device',
    cancel: 'Cancel',
    settingsTitle: 'Settings & Capacitor Android APK Guide',
    themeLabel: 'Appearance',
    themeDark: 'Dark',
    themeLight: 'Light',
    languageLabel: 'Language',
    sleepTimer: 'Sleep Timer',
    sleepOff: 'Off',
    playbackSpeed: 'Playback Speed',
    capacitorTitle: 'Capacitor Android APK Ready',
    capacitorDesc:
      'Configured with capacitor.config.ts and @capacitor/filesystem to save offline audio directly into Documents/Nabra on Android devices.',
    downloadedBadge: 'Saved Locally',
  },
} as const;
