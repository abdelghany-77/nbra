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

/**
 * Native Android/iOS Capacitor downloader for YouTube vocal-only tracks.
 * Runs directly from the user's phone network via CapacitorHttp (no datacenter IP block)
 * and returns a real playable/savable audio/mp4 (.m4a) Blob for local storage in Documents/SadaSafi/.
 */
export async function downloadYouTubeAudioOnNativePhone(
  videoId: string
): Promise<{ blob: Blob; mimeType: string } | null> {
  if (!isCapacitorNative() || !YOUTUBE_VIDEO_ID_RE.test(videoId)) {
    return null;
  }

  try {
    const playerRes = await CapacitorHttp.post({
      url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      },
      data: {
        context: {
          client: {
            clientName: 'ANDROID_VR',
            clientVersion: '1.60.19',
            androidSdkVersion: 32,
            hl: 'ar',
          },
        },
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      },
    });

    if (playerRes.status !== 200 || !playerRes.data) return null;
    const data =
      typeof playerRes.data === 'string'
        ? (JSON.parse(playerRes.data) as {
            streamingData?: { adaptiveFormats?: InnertubeAdaptiveFormat[] };
          })
        : (playerRes.data as {
            streamingData?: { adaptiveFormats?: InnertubeAdaptiveFormat[] };
          });

    const audioFormats = (data.streamingData?.adaptiveFormats ?? [])
      .filter((f) => Boolean(f.url) && Boolean(f.mimeType?.startsWith('audio/mp4')))
      .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

    const chosen = audioFormats[0];
    if (!chosen?.url) return null;

    const parsed = new URL(chosen.url);
    if (parsed.protocol !== 'https:' || !ALLOWED_YT_AUDIO_HOST.test(parsed.hostname)) {
      return null;
    }

    const audioRes = await CapacitorHttp.get({
      url: parsed.toString(),
      responseType: 'blob',
    });

    if (audioRes.status !== 200 || typeof audioRes.data !== 'string') return null;

    const binary = atob(audioRes.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'audio/mp4' });
    if (blob.size < 10_000) return null;

    return { blob, mimeType: 'audio/mp4' };
  } catch {
    return null;
  }
}
