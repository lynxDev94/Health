import { assertInt } from "./guards";

/** A session open longer than this was probably forgotten: ask for the end time. */
export const LONG_SESSION_SECONDS = 4 * 60 * 60;
export const MAX_SESSION_SECONDS = 24 * 60 * 60;
/** A confirmed end time may be this far ahead of the server clock (phone clocks drift). */
const CLOCK_SKEW_MS = 5 * 60_000;
const MINUTE_MS = 60_000;
/** Guess for a forgotten session with nothing better to go on. */
const DEFAULT_GUESS_SECONDS = 60 * 60;

export function isLongSession(startedAtMs: number, nowMs: number): boolean {
  return nowMs - startedAtMs > LONG_SESSION_SECONDS * 1000;
}

export type FinishTimesInput = {
  startedAtMs: number;
  nowMs: number;
  /** time measured by a timer (pauses excluded) */
  activeSeconds?: number;
  /** end time the user confirmed; only used for a long session, ignored otherwise */
  confirmedEndMs?: number;
};

export type FinishTimes =
  | { ok: true; endedAtMs: number; durationSeconds: number }
  | { ok: false; reason: "confirm-end" | "end-before-start" | "end-in-future" };

/**
 * When a session ended and how long it counts for. A long session needs a confirmed
 * end time; otherwise it ends now. The duration never exceeds the wall clock (start to
 * end) nor 24 h, and a timer's active time wins when it is shorter.
 */
export function finishTimes({
  startedAtMs,
  nowMs,
  activeSeconds,
  confirmedEndMs,
}: FinishTimesInput): FinishTimes {
  if (!Number.isFinite(startedAtMs) || !Number.isFinite(nowMs)) {
    throw new RangeError("startedAtMs and nowMs must be timestamps.");
  }
  if (activeSeconds !== undefined) {
    assertInt("activeSeconds", activeSeconds, 0, MAX_SESSION_SECONDS);
  }
  // The start comes from the database clock: never end before it.
  const latestEnd = Math.max(nowMs, startedAtMs);

  let endedAtMs: number;
  if (!isLongSession(startedAtMs, nowMs)) {
    endedAtMs = latestEnd;
  } else if (confirmedEndMs === undefined) {
    return { ok: false, reason: "confirm-end" };
  } else {
    // The picker works in whole minutes: the start's own minute is allowed.
    const startMinute = Math.floor(startedAtMs / MINUTE_MS) * MINUTE_MS;
    if (!Number.isFinite(confirmedEndMs) || confirmedEndMs < startMinute) {
      return { ok: false, reason: "end-before-start" };
    }
    if (confirmedEndMs > nowMs + CLOCK_SKEW_MS) {
      return { ok: false, reason: "end-in-future" };
    }
    endedAtMs = Math.min(Math.max(confirmedEndMs, startedAtMs), latestEnd);
  }

  const wallClock = Math.round((endedAtMs - startedAtMs) / 1000);
  const durationSeconds = Math.min(
    activeSeconds ?? wallClock,
    wallClock,
    MAX_SESSION_SECONDS,
  );
  return { ok: true, endedAtMs, durationSeconds };
}

export type EndGuessInput = {
  startedAtMs: number;
  nowMs: number;
  activeSeconds?: number;
  /** when the latest completed set was added */
  lastSetMs?: number;
};

/**
 * Prefill for "Finished at" on a forgotten session: the latest completed set, else
 * start + the timer's time (unless the timer was left running too), else start + 1 h.
 */
export function guessEndMs({
  startedAtMs,
  nowMs,
  activeSeconds,
  lastSetMs,
}: EndGuessInput): number {
  const timerSeconds =
    activeSeconds !== undefined && activeSeconds <= LONG_SESSION_SECONDS
      ? activeSeconds
      : undefined;
  const guess =
    lastSetMs ?? startedAtMs + (timerSeconds ?? DEFAULT_GUESS_SECONDS) * 1000;
  return Math.min(nowMs, Math.max(startedAtMs, guess));
}
