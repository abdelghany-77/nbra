interface YTPlayerInstance {
  loadVideoById(videoId: string): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  setVolume(vol0to100: number): void;
  setPlaybackRate(rate: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}

interface YTGlobal {
  Player: new (
    el: HTMLElement | string,
    opts: {
      height: string;
      width: string;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (ev: { data: number }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTGlobal> | null = null;

function loadYouTubeIframeApi(): Promise<YTGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube API failed to initialize'));
      }
    };

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => reject(new Error('Failed to load YouTube IFrame API'));
    document.head.appendChild(script);
  });

  return ytApiPromise;
}

export interface YouTubeBridgeCallbacks {
  onPlay: () => void;
  onPause: () => void;
  onEnded: () => void;
  onTimeUpdate: (currentSec: number, durationSec: number) => void;
  onError: () => void;
}

/**
 * Hidden YouTube IFrame Audio Bridge allowing real playback of YouTube
 * vocal-only tracks directly from the user's browser, controlled by our Studio Player UI.
 */
export class YouTubeAudioBridge {
  private container: HTMLDivElement | null = null;
  private player: YTPlayerInstance | null = null;
  private ready = false;
  private pendingVideoId: string | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private callbacks: YouTubeBridgeCallbacks;

  constructor(callbacks: YouTubeBridgeCallbacks) {
    this.callbacks = callbacks;
  }

  private async ensurePlayer(initialVideoId: string): Promise<void> {
    if (this.player && this.ready) return;

    const YT = await loadYouTubeIframeApi();
    if (!this.container) {
      const div = document.createElement('div');
      div.id = 'sada-safi-yt-audio-host';
      div.setAttribute('aria-hidden', 'true');
      div.style.position = 'fixed';
      div.style.width = '1px';
      div.style.height = '1px';
      div.style.opacity = '0.001';
      div.style.pointerEvents = 'none';
      div.style.bottom = '0';
      div.style.left = '0';
      document.body.appendChild(div);
      this.container = div;
    }

    const inner = document.createElement('div');
    this.container.innerHTML = '';
    this.container.appendChild(inner);

    await new Promise<void>((resolve) => {
      this.player = new YT.Player(inner, {
        height: '1',
        width: '1',
        videoId: initialVideoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            this.ready = true;
            if (this.pendingVideoId && this.pendingVideoId !== initialVideoId) {
              this.player?.loadVideoById(this.pendingVideoId);
            } else {
              this.player?.playVideo();
            }
            this.startPolling();
            resolve();
          },
          onStateChange: (ev) => {
            if (ev.data === 1) {
              this.callbacks.onPlay();
              this.startPolling();
            } else if (ev.data === 2) {
              this.callbacks.onPause();
            } else if (ev.data === 0) {
              this.callbacks.onEnded();
            }
          },
          onError: () => {
            this.callbacks.onError();
          },
        },
      });
    });
  }

  private startPolling(): void {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      if (!this.player || !this.ready) return;
      try {
        const cur = this.player.getCurrentTime();
        const dur = this.player.getDuration();
        if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
          this.callbacks.onTimeUpdate(cur, dur);
        }
      } catch {
        // ignore polling errors during transitions
      }
    }, 500);
  }

  public async playVideo(videoId: string, volume0to1: number, rate: number): Promise<void> {
    this.pendingVideoId = videoId;
    await this.ensurePlayer(videoId);
    if (this.player && this.ready) {
      this.player.setVolume(Math.round(volume0to1 * 100));
      try {
        this.player.setPlaybackRate(rate);
      } catch {
        // ignore unsupported rate
      }
      this.player.loadVideoById(videoId);
      this.player.playVideo();
    }
  }

  public play(): void {
    this.player?.playVideo();
  }

  public pause(): void {
    this.player?.pauseVideo();
  }

  public stop(): void {
    if (this.player && this.ready) {
      try {
        this.player.stopVideo();
      } catch {
        // ignore
      }
    }
  }

  public seek(sec: number): void {
    if (this.player && this.ready) {
      this.player.seekTo(sec, true);
    }
  }

  public setVolume(vol0to1: number): void {
    if (this.player && this.ready) {
      this.player.setVolume(Math.round(Math.max(0, Math.min(1, vol0to1)) * 100));
    }
  }

  public setPlaybackRate(rate: number): void {
    if (this.player && this.ready) {
      try {
        this.player.setPlaybackRate(rate);
      } catch {
        // ignore
      }
    }
  }

  public dispose(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    try {
      this.player?.destroy();
    } catch {
      // ignore
    }
    this.player = null;
    this.ready = false;
    if (this.container?.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
  }
}
