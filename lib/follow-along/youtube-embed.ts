// No imports: the player (client) and its tests use this.
//
// The follow-along player talks to YouTube's privacy-enhanced embed with postMessage
// only: YouTube's own API script would run inside the app's origin, where it could read
// the session (docs/decisions.md). This is the message protocol that script uses.

export const EMBED_ORIGIN = "https://www.youtube-nocookie.com";

/** YouTube's player states: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued. */
export const PLAYING = 1;

export function embedUrl(videoId: string, appOrigin: string): string {
  const params = new URLSearchParams({
    enablejsapi: "1",
    playsinline: "1",
    rel: "0",
    origin: appOrigin,
  });
  return `${EMBED_ORIGIN}/embed/${videoId}?${params}`;
}

/** Asks the embed to start sending its state (repeat until it answers). */
export const LISTENING = JSON.stringify({
  event: "listening",
  id: 1,
  channel: "widget",
});

export function playerCommand(func: "pauseVideo" | "playVideo"): string {
  return JSON.stringify({ event: "command", func, args: [], id: 1 });
}

export type PlayerUpdate = {
  /** player state, when this message carries one */
  state: number | null;
  /** video length in seconds, when this message carries it */
  duration: number | null;
};

/**
 * What a message from the embed says, or null when it isn't one: wrong origin, not
 * YouTube's JSON, or nothing the player needs. The message is untrusted input.
 */
export function readPlayerMessage(
  origin: string,
  data: unknown,
): PlayerUpdate | null {
  if (origin !== EMBED_ORIGIN || typeof data !== "string") return null;
  let message: unknown;
  try {
    message = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(message)) return null;
  if (message.event === "onReady") return { state: null, duration: null };
  if (message.event === "onStateChange") {
    return { state: stateOf(message.info), duration: null };
  }
  if (message.event === "infoDelivery" && isRecord(message.info)) {
    return {
      state: stateOf(message.info.playerState),
      duration: secondsOf(message.info.duration),
    };
  }
  return null;
}

function stateOf(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function secondsOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
