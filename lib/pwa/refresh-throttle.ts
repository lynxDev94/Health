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
