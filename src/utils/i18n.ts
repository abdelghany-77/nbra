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
      return 'بدون موسيقى';
    case 'vocal-chorus':
      return 'أكابيلا';
    case 'spoken-poetry':
      return 'شعر وإلقاء';
  }
}

export const COPY = {
  ar: {
    brand: 'نَبْرَة',
    navDiscover: 'الرئيسية',
    navSearch: 'البحث',
    navDownloads: 'التحميلات',
    navLibrary: 'مكتبتي',
    importLocal: 'استيراد من الجهاز',
    heroTitle: 'استمع للأناشيد والقصائد بدون موسيقى',
    heroSubtitle:
      'ابحث عن أي نشيد أو أكابيلا أو قصيدة بدون موسيقى، واحفظ مقاطعك على جهازك لتستمع إليها في أي وقت.',
    heroPlayBtn: 'تشغيل المختارات',
    heroSearchBtn: 'ابحث الآن',
    curatedCollections: 'مختارات نبرة',
    trendingVocals: 'مختارات للاستماع',
    filterAll: 'الكل',
    filterPure: 'بدون موسيقى',
    filterChorus: 'أكابيلا',
    filterPoetry: 'شعر وإلقاء',
    searchPlaceholder: 'ابحث عن أغنية، فنان، أو نشيد بدون موسيقى...',
    searchAction: 'بحث',
    searchGuardTitle: 'تصفية تلقائية',
    searchGuardBody: 'تم استبعاد الكلمات المرتبطة بالموسيقى من البحث:',
    searchLiveNote: 'البحث يشمل يوتيوب وساوند كلاود والمكتبة',
    searchEmpty: 'لا توجد نتائج مطابقة حالياً. جرّب كلمة بحث أخرى مثل "كلام فرسان ويجز" أو "ماهر زين".',
    downloadsTitle: 'التحميلات',
    downloadsSubtitle: 'المقاطع المحفوظة على جهازك للاستماع بدون إنترنت.',
    storageUsed: 'المساحة المستخدمة',
    activeQueue: 'جاري التحميل',
    offlineReady: 'بدون إنترنت',
    saveToDisk: 'حفظ الملف على الجهاز',
    deleteDownload: 'حذف من الجهاز',
    downloadsEmpty: 'لا توجد تحميلات بعد. اضغط على أيقونة التحميل بجانب أي مقطع لحفظه على جهازك.',
    libraryTitle: 'مكتبتي',
    favoritesTab: 'المفضلة',
    playlistsTab: 'قوائم التشغيل',
    localFilesTab: 'ملفات الجهاز',
    createPlaylist: 'قائمة جديدة',
    playlistNamePlaceholder: 'اسم القائمة...',
    addPlaylistBtn: 'إنشاء',
    noFavorites: 'لم تضف أي مقطع إلى المفضلة بعد.',
    noLocalFiles: 'أضف ملفاتك الصوتية (MP3 / WAV / M4A) من جهازك للاستماع إليها هنا.',
    nowPlaying: 'يعمل الآن',
    equalizer: 'المعادل الصوتي',
    lyrics: 'الكلمات',
    queue: 'التالي',
    downloadSheetTitle: 'تحميل المقطع',
    chooseQuality: 'اختر جودة الصوت',
    confirmDownload: 'تحميل الآن',
    cancel: 'إلغاء',
    settingsTitle: 'الإعدادات',
    themeLabel: 'المظهر',
    themeDark: 'داكن',
    themeLight: 'فاتح',
    languageLabel: 'اللغة',
    sleepTimer: 'مؤقت النوم',
    sleepOff: 'متوقف',
    playbackSpeed: 'سرعة التشغيل',
    downloadedBadge: 'محفوظ',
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
    settingsTitle: 'Settings',
    themeLabel: 'Appearance',
    themeDark: 'Dark',
    themeLight: 'Light',
    languageLabel: 'Language',
    sleepTimer: 'Sleep Timer',
    sleepOff: 'Off',
    playbackSpeed: 'Playback Speed',
    downloadedBadge: 'Saved Locally',
  },
} as const;
