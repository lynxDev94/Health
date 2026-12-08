import { describe, expect, it } from "vitest";

import {
  type WatchClock,
  played,
  playedMs,
  saved,
  stopped,
} from "./watch-clock";

const paused: WatchClock = { watchedMs: 0, since: null };

describe("watch clock", () => {
  it("adds the time between play and pause", () => {
    const clock = stopped(played(paused, 1000), 61_000);
    expect(clock).toEqual({ watchedMs: 60_000, since: null });
  });

  it("ignores a second play report while playing", () => {
    const clock = played(played(paused, 1000), 5000);
    expect(clock.since).toBe(1000);
  });

  it("adds nothing when paused twice", () => {
    const once = stopped(played(paused, 0), 10_000);
    expect(stopped(once, 50_000)).toEqual(once);
  });

  it("counts a periodic save once, then keeps playing", () => {
    const afterSave = saved(played(paused, 0), 5000);
    expect(afterSave).toEqual({ watchedMs: 5000, since: 5000 });
    expect(stopped(afterSave, 7000)).toEqual({ watchedMs: 7000, since: null });
  });

  it("saves nothing while paused", () => {
    expect(saved(paused, 5000)).toEqual(paused);
  });

  it("counts a replay after the video ended", () => {
    const first = stopped(played(paused, 0), 10_000);
    const replay = stopped(played(first, 20_000), 25_000);
    expect(replay.watchedMs).toBe(15_000);
  });

  it("never goes back when the device clock does", () => {
    expect(stopped(played(paused, 10_000), 4000).watchedMs).toBe(0);
  });

  it("shows the running stretch on top of the total", () => {
    const clock: WatchClock = { watchedMs: 30_000, since: 100_000 };
    expect(playedMs(clock, 102_000)).toBe(32_000);
    expect(playedMs({ ...clock, since: null }, 102_000)).toBe(30_000);
  });
});
