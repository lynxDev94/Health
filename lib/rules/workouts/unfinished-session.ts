import { type IsoDate, toDayNumber } from "@/lib/dates/iso-date";

/** An open session this old was left behind: cleaned up (gym) or offered for logging. */
export const UNFINISHED_AFTER_MS = 12 * 60 * 60 * 1000;

/** Minutes offered for a stopwatch session with no plan to go on. */
export const STOPWATCH_DEFAULT_MINUTES = 30;

export function isPastUnfinishedWindow(
  startedAtMs: number,
  nowMs: number,
): boolean {
  return nowMs - startedAtMs > UNFINISHED_AFTER_MS;
}

export type OpenSessionFate = "keep" | "discard" | "unfinished";

/**
 * What to do with the open session. Past 12 hours, a session logged set by set with no
 * set done was never used, so it is deleted. A timer session's time lives only in the
 * browser, so it is never deleted silently: Today offers to log or discard it.
 */
export function openSessionFate(input: {
  startedAtMs: number;
  nowMs: number;
  loggedBySets: boolean;
  doneSets: number;
}): OpenSessionFate {
  if (!isPastUnfinishedWindow(input.startedAtMs, input.nowMs)) return "keep";
  if (!input.loggedBySets) return "unfinished";
  return input.doneSets === 0 ? "discard" : "keep";
}

/**
 * Minutes to prefill when logging an unfinished timer session: the planned length,
 * else the interval timer's full length (work rounds plus the rests between), else 30.
 */
export function unfinishedPrefillMinutes(input: {
  plannedMinutes: number | null;
  timed: { rounds: number; workSeconds: number; restSeconds: number } | null;
}): number {
  if (input.plannedMinutes !== null && input.plannedMinutes > 0) {
    return input.plannedMinutes;
  }
  if (input.timed) {
    const { rounds, workSeconds, restSeconds } = input.timed;
    const seconds =
      rounds * workSeconds + Math.max(0, rounds - 1) * restSeconds;
    return Math.max(1, Math.round(seconds / 60));
  }
  return STOPWATCH_DEFAULT_MINUTES;
}

/** "yesterday", or "on Mon 7 Dec" for an older day (`today` for the same day). */
export function startedDayText(date: IsoDate, today: IsoDate): string {
  const days = toDayNumber(today) - toDayNumber(date);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  const label = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(toDayNumber(date) * 86_400_000));
  return `on ${label}`;
}
