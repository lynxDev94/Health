import { describe, expect, it } from "vitest";

import {
  parseIntervalState,
  parseRestState,
  parseStopwatchState,
  parseWatchState,
  WATCH_KEEP_MS,
} from "./timer-state";

const config = { rounds: 6, workSeconds: 180, restSeconds: 60 };

describe("parseIntervalState", () => {
  it("accepts setup, running (paused or not) and done", () => {
    for (const run of [
      { status: "setup" },
      { status: "running", startedAt: 1000, pausedMs: 0, pausedAt: null },
      { status: "running", startedAt: 1000, pausedMs: 500, pausedAt: 9000 },
      { status: "done", activeMs: 42_000 },
    ]) {
      expect(parseIntervalState({ config, run })).toEqual({ config, run });
    }
  });

  it("keeps a draft's call seed, and drops a malformed one", () => {
    const run = { status: "setup" };
    expect(parseIntervalState({ config, run, seed: "abc-123" })).toEqual({
      config,
      run,
      seed: "abc-123",
    });
    expect(parseIntervalState({ config, run, seed: "<script>" })).toEqual({
      config,
      run,
    });
  });

  it("drops unknown fields", () => {
    expect(
      parseIntervalState({
        config: { ...config, extra: 1 },
        run: { status: "setup", startedAt: 5 },
      }),
    ).toEqual({ config, run: { status: "setup" } });
  });

  it("rejects an out-of-range or fractional config", () => {
    for (const bad of [
      { ...config, rounds: 0 },
      { ...config, rounds: 31 },
      { ...config, workSeconds: 30.5 },
      { ...config, restSeconds: -10 },
      { rounds: 6, workSeconds: 180 },
    ]) {
      expect(
        parseIntervalState({ config: bad, run: { status: "setup" } }),
      ).toBeNull();
    }
  });

  it("rejects a malformed run", () => {
    for (const run of [
      { status: "running", startedAt: -1, pausedMs: 0, pausedAt: null },
      { status: "running", startedAt: 1000, pausedMs: 0 },
      { status: "running", startedAt: "1000", pausedMs: 0, pausedAt: null },
      { status: "done", activeMs: Number.POSITIVE_INFINITY },
      { status: "other" },
      null,
    ]) {
      expect(parseIntervalState({ config, run })).toBeNull();
    }
  });

  it("rejects non-objects", () => {
    expect(parseIntervalState(null)).toBeNull();
    expect(parseIntervalState([config])).toBeNull();
    expect(parseIntervalState("x")).toBeNull();
  });
});

describe("parseStopwatchState", () => {
  it("accepts running and paused stopwatches", () => {
    const running = { startedAt: 1000, accumulatedMs: 0, url: "" };
    const paused = {
      startedAt: null,
      accumulatedMs: 60_000,
      url: "https://youtu.be/abc",
    };
    expect(parseStopwatchState(running)).toEqual(running);
    expect(parseStopwatchState(paused)).toEqual(paused);
  });

  it("rejects negative times, a missing url or one over 500 characters", () => {
    for (const bad of [
      { startedAt: null, accumulatedMs: -1, url: "" },
      { startedAt: -5, accumulatedMs: 0, url: "" },
      { startedAt: null, accumulatedMs: 0 },
      { startedAt: null, accumulatedMs: 0, url: "x".repeat(501) },
    ]) {
      expect(parseStopwatchState(bad)).toBeNull();
    }
  });
});

describe("parseRestState", () => {
  it("accepts an end time and rejects anything else", () => {
    expect(parseRestState({ endsAt: 123 })).toEqual({ endsAt: 123 });
    expect(parseRestState({ endsAt: "123" })).toBeNull();
    expect(parseRestState({})).toBeNull();
  });
});

describe("parseWatchState", () => {
  const now = 1_000_000_000;

  it("reads the played time and when it was saved", () => {
    expect(parseWatchState({ watchedMs: 90_000, savedAt: now }, now)).toEqual({
      watchedMs: 90_000,
      savedAt: now,
    });
  });

  it("drops played time older than the keep window", () => {
    const old = { watchedMs: 90_000, savedAt: now - WATCH_KEEP_MS - 1 };
    expect(parseWatchState(old, now)).toBeNull();
  });

  it("refuses a value without its save time or with a bad total", () => {
    expect(parseWatchState({ watchedMs: 90_000 }, now)).toBeNull();
    expect(parseWatchState({ watchedMs: -1, savedAt: now }, now)).toBeNull();
    expect(parseWatchState("90", now)).toBeNull();
  });
});
