import { CapacitorHttp } from '@capacitor/core';
import { isCapacitorNative } from './localStorageDb';

const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const ALLOWED_YT_AUDIO_HOST = /^[a-z0-9-]+\.googlevideo\.com$/i;

interface InnertubeAdaptiveFormat {
  url?: string;
  mimeType?: string;
  itag?: number;
  bitrate?: number;
}

interface InnertubeClientPreset {
  userAgent: string;
  client: Record<string, unknown>;
}

const CLIENT_PRESETS: InnertubeClientPreset[] = [
  {
    userAgent:
      'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
    client: {
      clientName: 'ANDROID_VR',
      clientVersion: '1.60.19',
      androidSdkVersion: 32,
      hl: 'ar',
    },
  },
  {
    userAgent: 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)',
    client: {
      clientName: 'IOS',
      clientVersion: '19.29.1',
      deviceMake: 'Apple',
      deviceModel: 'iPhone16,2',
      hl: 'ar',
    },
  },
  {
    userAgent: 'com.google.android.youtube/19.29.37 (Linux; U; Android 14) gzip',
    client: {
      clientName: 'ANDROID',
      clientVersion: '19.29.37',
      androidSdkVersion: 34,
      hl: 'ar',
    },
  },
];

/**
 * Native Android/iOS Capacitor downloader for YouTube vocal-only tracks.
 * Runs directly from the user's phone network via CapacitorHttp across multiple
 * Innertube mobile clients and returns a real playable/savable audio Blob for Documents/Nabra/.
 */
export async function downloadYouTubeAudioOnNativePhone(
  videoId: string
): Promise<{ blob: Blob; mimeType: string } | null> {
  if (!isCapacitorNative() || !YOUTUBE_VIDEO_ID_RE.test(videoId)) {
    return null;
  }

  for (const preset of CLIENT_PRESETS) {
    try {
      const playerRes = await CapacitorHttp.post({
        url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': preset.userAgent,
        },
        data: {
          context: {
            client: preset.client,
          },
          videoId,
          contentCheckOk: true,
          racyCheckOk: true,
        },
      });

      if (playerRes.status !== 200 || !playerRes.data) continue;
      const data =
        typeof playerRes.data === 'string'
          ? (JSON.parse(playerRes.data) as {
              streamingData?: { adaptiveFormats?: InnertubeAdaptiveFormat[] };
            })
          : (playerRes.data as {
              streamingData?: { adaptiveFormats?: InnertubeAdaptiveFormat[] };
            });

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
      if (parsed.protocol !== 'https:' || !ALLOWED_YT_AUDIO_HOST.test(parsed.hostname)) {
        continue;
      }

      const audioRes = await CapacitorHttp.get({
        url: parsed.toString(),
        headers: {
          'User-Agent': preset.userAgent,
        },
        responseType: 'blob',
      });

      if (audioRes.status < 200 || audioRes.status >= 300 || typeof audioRes.data !== 'string') {
        continue;
      }

      const binary = atob(audioRes.data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const mimeType = chosen.mimeType?.startsWith('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const blob = new Blob([bytes], { type: mimeType });
      if (blob.size < 10_000) continue;

      return { blob, mimeType };
    } catch {
      // Try next Innertube client preset
    }
  }

  return null;
}
