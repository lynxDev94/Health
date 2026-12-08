import { describe, expect, it } from "vitest";

import { finishTimes, guessEndMs, isLongSession } from "./finish-time";

const START = Date.UTC(2026, 11, 8, 18, 0, 0);
const MIN = 60_000;
const HOUR = 60 * MIN;

describe("isLongSession", () => {
  it("is true only past 4 hours", () => {
    expect(isLongSession(START, START + 4 * HOUR)).toBe(false);
    expect(isLongSession(START, START + 4 * HOUR + 1000)).toBe(true);
  });
});

describe("finishTimes", () => {
  it("ends now and counts the wall clock for a normal session", () => {
    expect(
      finishTimes({ startedAtMs: START, nowMs: START + 75 * MIN }),
    ).toEqual({
      ok: true,
      endedAtMs: START + 75 * MIN,
      durationSeconds: 75 * 60,
    });
  });

  it("uses the timer's active time when it is shorter", () => {
    const result = finishTimes({
      startedAtMs: START,
      nowMs: START + 40 * MIN,
      activeSeconds: 24 * 60,
    });
    expect(result).toMatchObject({ ok: true, durationSeconds: 24 * 60 });
  });

  it("never counts more than the wall clock", () => {
    const result = finishTimes({
      startedAtMs: START,
      nowMs: START + 10 * MIN,
      activeSeconds: 3 * 60 * 60,
    });
    expect(result).toMatchObject({ ok: true, durationSeconds: 10 * 60 });
  });

  it("never ends before the start when the clocks disagree", () => {
    expect(finishTimes({ startedAtMs: START, nowMs: START - 5000 })).toEqual({
      ok: true,
      endedAtMs: START,
      durationSeconds: 0,
    });
  });

  it("asks for the end time of a session open over 4 hours", () => {
    expect(
      finishTimes({ startedAtMs: START, nowMs: START + 14 * HOUR }),
    ).toEqual({ ok: false, reason: "confirm-end" });
  });

  it("uses the confirmed end time", () => {
    expect(
      finishTimes({
        startedAtMs: START,
        nowMs: START + 14 * HOUR,
        confirmedEndMs: START + 70 * MIN,
      }),
    ).toEqual({
      ok: true,
      endedAtMs: START + 70 * MIN,
      durationSeconds: 70 * 60,
    });
  });

  it("still prefers a shorter active time with a confirmed end", () => {
    const result = finishTimes({
      startedAtMs: START,
      nowMs: START + 14 * HOUR,
      activeSeconds: 30 * 60,
      confirmedEndMs: START + 70 * MIN,
    });
    expect(result).toMatchObject({ ok: true, durationSeconds: 30 * 60 });
  });

  it("accepts a confirmed long session up to 24 hours", () => {
    const result = finishTimes({
      startedAtMs: START,
      nowMs: START + 30 * HOUR,
      confirmedEndMs: START + 26 * HOUR,
    });
    expect(result).toMatchObject({ ok: true, durationSeconds: 24 * 60 * 60 });
  });

  it("rejects a confirmed end before the start's minute", () => {
    for (const confirmedEndMs of [START - MIN, START - 1, Number.NaN]) {
      expect(
        finishTimes({
          startedAtMs: START,
          nowMs: START + 5 * HOUR,
          confirmedEndMs,
        }),
      ).toEqual({ ok: false, reason: "end-before-start" });
    }
  });

  it("accepts the start's own minute (the picker has no seconds)", () => {
    const startedAtMs = START + 30_000;
    expect(
      finishTimes({
        startedAtMs,
        nowMs: START + 5 * HOUR,
        confirmedEndMs: START,
      }),
    ).toEqual({ ok: true, endedAtMs: startedAtMs, durationSeconds: 0 });
  });

  it("rejects a confirmed end in the future, allowing 5 minutes of skew", () => {
    const nowMs = START + 5 * HOUR;
    expect(
      finishTimes({
        startedAtMs: START,
        nowMs,
        confirmedEndMs: nowMs + 6 * MIN,
      }),
    ).toEqual({ ok: false, reason: "end-in-future" });
    expect(
      finishTimes({
        startedAtMs: START,
        nowMs,
        confirmedEndMs: nowMs + 4 * MIN,
      }),
    ).toEqual({ ok: true, endedAtMs: nowMs, durationSeconds: 5 * 60 * 60 });
  });

  it("ignores a confirmed end for a session under 4 hours", () => {
    expect(
      finishTimes({
        startedAtMs: START,
        nowMs: START + HOUR,
        confirmedEndMs: START + MIN,
      }),
    ).toEqual({ ok: true, endedAtMs: START + HOUR, durationSeconds: 60 * 60 });
  });

  it("rejects invalid inputs", () => {
    expect(() =>
      finishTimes({ startedAtMs: Number.NaN, nowMs: START }),
    ).toThrow();
    expect(() =>
      finishTimes({ startedAtMs: START, nowMs: START, activeSeconds: -1 }),
    ).toThrow();
  });
});

describe("guessEndMs", () => {
  const nowMs = START + 14 * HOUR;

  it("prefers the latest completed set", () => {
    expect(
      guessEndMs({ startedAtMs: START, nowMs, lastSetMs: START + 52 * MIN }),
    ).toBe(START + 52 * MIN);
  });

  it("uses start + the timer's time", () => {
    expect(guessEndMs({ startedAtMs: START, nowMs, activeSeconds: 1800 })).toBe(
      START + 30 * MIN,
    );
  });

  it("ignores a timer that was left running too", () => {
    expect(
      guessEndMs({ startedAtMs: START, nowMs, activeSeconds: 14 * 60 * 60 }),
    ).toBe(START + HOUR);
  });

  it("falls back to an hour, never past now", () => {
    expect(guessEndMs({ startedAtMs: START, nowMs })).toBe(START + HOUR);
    expect(guessEndMs({ startedAtMs: START, nowMs: START + 30 * MIN })).toBe(
      START + 30 * MIN,
    );
  });
});
