// Shapes of the timer state kept in browser storage, and their checks. Stored values
// come from the browser, so every read is checked before use. No imports from Zod:
// these run in client components.
import type { TimedDefaults } from "./constants";

export const TIMED_LIMITS = {
  rounds: { min: 1, max: 30 },
  workSeconds: { min: 10, max: 600 },
  restSeconds: { min: 0, max: 300 },
} as const satisfies Record<keyof TimedDefaults, { min: number; max: number }>;

export const STORED_URL_MAX = 500;

export type IntervalRun =
  | { status: "setup" }
  | {
      status: "running";
      startedAt: number;
      pausedMs: number;
      pausedAt: number | null;
    }
  | { status: "done"; activeMs: number };

export type IntervalState = {
  config: TimedDefaults;
  run: IntervalRun;
  /**
   * Seeds the boxing calls. A draft picks one before its session exists, so the
   * rounds shown before Start stay the same after (else the session id seeds them).
   */
  seed?: string;
};

const SEED = /^[A-Za-z0-9-]{1,64}$/;
export type StopwatchState = {
  startedAt: number | null;
  accumulatedMs: number;
  url: string;
};
export type RestState = { endsAt: number };
/** Follow-along: time the video has played in the app, saved every few seconds. */
export type WatchState = { watchedMs: number; savedAt: number };

/** Played time older than this is dropped: Done would log it on the wrong day. */
export const WATCH_KEEP_MS = 6 * 60 * 60 * 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A non-negative finite number (a timestamp or a duration in ms). */
function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function parseConfig(value: unknown): TimedDefaults | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(TIMED_LIMITS) as (keyof TimedDefaults)[];
  const ok = keys.every((key) => {
    const v = value[key];
    const { min, max } = TIMED_LIMITS[key];
    return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
  });
  if (!ok) return null;
  return {
    rounds: value.rounds as number,
    workSeconds: value.workSeconds as number,
    restSeconds: value.restSeconds as number,
  };
}

function parseRun(value: unknown): IntervalRun | null {
  if (!isRecord(value)) return null;
  if (value.status === "setup") return { status: "setup" };
  if (value.status === "done" && isTime(value.activeMs)) {
    return { status: "done", activeMs: value.activeMs };
  }
  if (
    value.status === "running" &&
    isTime(value.startedAt) &&
    isTime(value.pausedMs) &&
    (value.pausedAt === null || isTime(value.pausedAt))
  ) {
    return {
      status: "running",
      startedAt: value.startedAt,
      pausedMs: value.pausedMs,
      pausedAt: value.pausedAt,
    };
  }
  return null;
}

export function parseIntervalState(value: unknown): IntervalState | null {
  if (!isRecord(value)) return null;
  const config = parseConfig(value.config);
  const run = parseRun(value.run);
  if (!config || !run) return null;
  return typeof value.seed === "string" && SEED.test(value.seed)
    ? { config, run, seed: value.seed }
    : { config, run };
}

export function parseStopwatchState(value: unknown): StopwatchState | null {
  if (
    !isRecord(value) ||
    !(value.startedAt === null || isTime(value.startedAt)) ||
    !isTime(value.accumulatedMs) ||
    typeof value.url !== "string" ||
    value.url.length > STORED_URL_MAX
  ) {
    return null;
  }
  return {
    startedAt: value.startedAt,
    accumulatedMs: value.accumulatedMs,
    url: value.url,
  };
}

export function parseWatchState(
  value: unknown,
  now: number = Date.now(),
): WatchState | null {
  if (!isRecord(value) || !isTime(value.watchedMs) || !isTime(value.savedAt)) {
    return null;
  }
  if (now - value.savedAt > WATCH_KEEP_MS) return null;
  return { watchedMs: value.watchedMs, savedAt: value.savedAt };
}

export function parseRestState(value: unknown): RestState | null {
  return isRecord(value) && isTime(value.endsAt)
    ? { endsAt: value.endsAt }
    : null;
}
