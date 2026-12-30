import { CapacitorHttp } from '@capacitor/core';
import { isCapacitorNative } from './localStorageDb';

const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const ALLOWED_YT_AUDIO_HOST = /^[a-z0-9-]+\.googlevideo\.com$/i;
const MAX_DOWNLOAD_BYTES = 24 * 1024 * 1024;
const RANGE_CHUNK_BYTES = 1_500_000; // 1.5 MB chunks prevent Android bridge Base64 OOM & YouTube throttling

interface InnertubeAdaptiveFormat {
  url?: string;
  mimeType?: string;
  itag?: number;
  bitrate?: number;
  contentLength?: string;
}

interface InnertubeClientPreset {
  userAgent: string;
  headerClientName: string;
  client: Record<string, unknown>;
}

const CLIENT_PRESETS: InnertubeClientPreset[] = [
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
  {
    userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
    headerClientName: '3',
    client: {
      clientName: 'ANDROID',
      clientVersion: '20.10.38',
      androidSdkVersion: 34,
      osName: 'Android',
      osVersion: '14',
      hl: 'ar',
    },
  },
];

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

async function fetchYouTubeVisitorContext(
  videoId: string
): Promise<{ visitorData?: string; apiKey?: string }> {
  try {
    const res = await CapacitorHttp.get({
      url: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
      },
    });
    if (res.status < 200 || res.status >= 300 || typeof res.data !== 'string') {
      return {};
    }
    const vdMatch = res.data.match(/"VISITOR_DATA":"([^"]+)"/);
    const keyMatch = res.data.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
    return {
      visitorData: vdMatch?.[1],
      apiKey: keyMatch?.[1],
    };
  } catch {
    return {};
  }
}

async function downloadAudioUrlInChunks(
  url: string,
  userAgent: string,
  expectedLength: number
): Promise<Uint8Array<ArrayBuffer> | null> {
  // If we know the content length, fetch in 1.5MB Range slices (bypasses YouTube un-ranged throttling
  // and keeps every CapacitorHttp Base64 bridge payload safely below Android Binder limits).
  if (expectedLength > 0 && expectedLength <= MAX_DOWNLOAD_BYTES) {
    const chunks: Uint8Array[] = [];
    for (let start = 0; start < expectedLength; start += RANGE_CHUNK_BYTES) {
      const end = Math.min(expectedLength - 1, start + RANGE_CHUNK_BYTES - 1);
      const res = await CapacitorHttp.get({
        url,
        headers: {
          'User-Agent': userAgent,
          Range: `bytes=${start}-${end}`,
        },
        responseType: 'blob',
      });
      if ((res.status !== 200 && res.status !== 206) || typeof res.data !== 'string') {
        return null;
      }
      chunks.push(base64ToUint8Array(res.data));
    }
    return concatUint8Arrays(chunks);
  }

  // Fallback single ranged request when contentLength isn't advertised
  const audioRes = await CapacitorHttp.get({
    url,
    headers: {
      'User-Agent': userAgent,
      Range: `bytes=0-${MAX_DOWNLOAD_BYTES - 1}`,
    },
    responseType: 'blob',
  });
  if ((audioRes.status !== 200 && audioRes.status !== 206) || typeof audioRes.data !== 'string') {
    return null;
  }
  return base64ToUint8Array(audioRes.data);
}

/**
 * Native Android/iOS Capacitor downloader for YouTube vocal-only tracks.
 * Runs directly from the user's phone network via CapacitorHttp across multiple
 * Innertube mobile clients with VISITOR_DATA and chunked Range downloads.
 */
export async function downloadYouTubeAudioOnNativePhone(
  videoId: string
): Promise<{ blob: Blob; mimeType: string } | null> {
  if (!isCapacitorNative() || !YOUTUBE_VIDEO_ID_RE.test(videoId)) {
    return null;
  }

  const { visitorData, apiKey } = await fetchYouTubeVisitorContext(videoId);
  const endpoint = apiKey
    ? `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(apiKey)}&prettyPrint=false`
    : 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false';

  for (const preset of CLIENT_PRESETS) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': preset.userAgent,
        'X-YouTube-Client-Name': preset.headerClientName,
        'X-YouTube-Client-Version': String(preset.client.clientVersion ?? ''),
      };
      if (visitorData) {
        headers['X-Goog-Visitor-Id'] = visitorData;
      }

      const playerRes = await CapacitorHttp.post({
        url: endpoint,
        headers,
        data: {
          context: {
            client: {
              ...preset.client,
              ...(visitorData ? { visitorData } : {}),
            },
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
              playabilityStatus?: { status?: string };
              streamingData?: { adaptiveFormats?: InnertubeAdaptiveFormat[] };
            })
          : (playerRes.data as {
              playabilityStatus?: { status?: string };
              streamingData?: { adaptiveFormats?: InnertubeAdaptiveFormat[] };
            });

      if (data.playabilityStatus?.status && data.playabilityStatus.status !== 'OK') {
        continue;
      }

      const formats = data.streamingData?.adaptiveFormats ?? [];
      // Prefer compact standard AAC audio/mp4 (itag 140 ~128kbps) for fast, reliable phone saving
      const mp4Formats = formats
        .filter((f) => Boolean(f.url) && Boolean(f.mimeType?.startsWith('audio/mp4')))
        .sort((a, b) => (a.itag === 140 ? -1 : b.itag === 140 ? 1 : (b.bitrate ?? 0) - (a.bitrate ?? 0)));
      const webmFormats = formats
        .filter((f) => Boolean(f.url) && Boolean(f.mimeType?.startsWith('audio/webm')))
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

      const chosen = mp4Formats[0] ?? webmFormats[0];
      if (!chosen?.url) continue;

      const parsed = new URL(chosen.url);
      if (parsed.protocol !== 'https:' || !ALLOWED_YT_AUDIO_HOST.test(parsed.hostname)) {
        continue;
      }

      const expectedLen = Number(chosen.contentLength ?? 0);
      if (expectedLen > MAX_DOWNLOAD_BYTES) continue;

      const bytes = await downloadAudioUrlInChunks(parsed.toString(), preset.userAgent, expectedLen);
      if (!bytes || bytes.byteLength < 10_000) continue;

      const mimeType = chosen.mimeType?.startsWith('audio/webm') ? 'audio/webm' : 'audio/mp4';
      return { blob: new Blob([bytes], { type: mimeType }), mimeType };
    } catch {
      // Try next Innertube client preset
    }
  }

  return null;
}
