// The time a follow-along video has played here: a saved total plus the stretch
// playing now. Pure, so the player's pause, save and hide paths are tested here.

export type WatchClock = {
  /** played time already added up */
  watchedMs: number;
  /** when the stretch playing now started, null while paused */
  since: number | null;
};

/** The video plays: start a stretch, unless one is running. */
export function played(clock: WatchClock, now: number): WatchClock {
  return clock.since === null ? { ...clock, since: now } : clock;
}

/** The video stopped (paused, ended, buffering) or the page was hidden. */
export function stopped(clock: WatchClock, now: number): WatchClock {
  if (clock.since === null) return clock;
  return {
    watchedMs: clock.watchedMs + stretch(clock.since, now),
    since: null,
  };
}

/** Adds the running stretch to the total and keeps playing (a periodic save). */
export function saved(clock: WatchClock, now: number): WatchClock {
  if (clock.since === null) return clock;
  return { watchedMs: clock.watchedMs + stretch(clock.since, now), since: now };
}

/** The total including the running stretch, for the clock on screen. */
export function playedMs(clock: WatchClock, now: number): number {
  return (
    clock.watchedMs + (clock.since === null ? 0 : stretch(clock.since, now))
  );
}

/** A clock change (the device's, or a bad timestamp) never takes time away. */
function stretch(since: number, now: number): number {
  return Math.max(0, now - since);
}
