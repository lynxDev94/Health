"use client";

// The parts of YouTube's IFrame Player API the follow-along player uses.
// https://developers.google.com/youtube/iframe_api_reference

export const PLAYER_STATE = {
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

export type YouTubePlayer = {
  getDuration(): number;
  pauseVideo(): void;
  destroy(): void;
};

type PlayerOptions = {
  host: string;
  videoId: string;
  width: string;
  height: string;
  playerVars: Record<string, number | string>;
  events: {
    onReady: (event: { target: YouTubePlayer }) => void;
    onStateChange: (event: { data: number }) => void;
  };
};

type YouTubeNamespace = {
  Player: new (element: HTMLElement, options: PlayerOptions) => YouTubePlayer;
};

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const API_SRC = "https://www.youtube.com/iframe_api";
const LOAD_TIMEOUT_MS = 10_000;
let loading: Promise<YouTubeNamespace> | null = null;

/** Loads the API script once; rejects if it doesn't come up (blocked, offline). */
export function loadYouTubeApi(): Promise<YouTubeNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  loading ??= new Promise<YouTubeNamespace>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      loading = null;
      reject(new Error("YouTube player didn't load."));
    }, LOAD_TIMEOUT_MS);
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      window.clearTimeout(timeout);
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = API_SRC;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timeout);
      loading = null;
      script.remove();
      reject(new Error("YouTube player didn't load."));
    };
    document.head.append(script);
  });
  return loading;
}

/** Privacy-enhanced embed: no YouTube cookies until the video is played. */
export const NOCOOKIE_HOST = "https://www.youtube-nocookie.com";

export function embedUrl(videoId: string): string {
  return `${NOCOOKIE_HOST}/embed/${videoId}?playsinline=1&rel=0`;
}
