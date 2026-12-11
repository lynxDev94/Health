/** Away from the app at least this long before coming back refreshes it. */
export const FOREGROUND_REFRESH_GAP_MS = 60_000;

/** Whether coming back should refresh: the app was hidden for at least the gap. */
export function shouldRefresh(
  nowMs: number,
  hiddenAtMs: number,
  gapMs = FOREGROUND_REFRESH_GAP_MS,
): boolean {
  return nowMs - hiddenAtMs >= gapMs;
}

/**
 * Whether the app should reload server data when it comes back (shown or focused).
 * Every screen's "today" comes from the server, so a new day for the user (the app left
 * open past midnight, or past their "day starts at" hour) always refreshes, however
 * short the time away. Otherwise only after the gap, and never offline.
 */
export function refreshOnReturn(input: {
  /** the day the screen was rendered for */
  renderedDay: string;
  /** the user's day now */
  currentDay: string;
  /** when the app was last hidden, or null if it wasn't */
  hiddenAtMs: number | null;
  nowMs: number;
  online: boolean;
}): boolean {
  if (!input.online) return false;
  if (input.currentDay !== input.renderedDay) return true;
  return (
    input.hiddenAtMs !== null && shouldRefresh(input.nowMs, input.hiddenAtMs)
  );
}
