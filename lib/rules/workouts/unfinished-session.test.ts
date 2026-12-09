import { describe, expect, it } from "vitest";

import type { IsoDate } from "@/lib/dates/iso-date";

import {
  STOPWATCH_DEFAULT_MINUTES,
  UNFINISHED_AFTER_MS,
  openSessionFate,
  startedDayText,
  unfinishedPrefillMinutes,
} from "./unfinished-session";

const NOW = Date.parse("2026-12-09T12:00:00Z");
const OLD = NOW - UNFINISHED_AFTER_MS - 1;
const RECENT = NOW - UNFINISHED_AFTER_MS + 60_000;

describe("openSessionFate", () => {
  it("keeps anything opened in the last 12 hours", () => {
    for (const loggedBySets of [true, false]) {
      expect(
        openSessionFate({
          startedAtMs: RECENT,
          nowMs: NOW,
          loggedBySets,
          doneSets: 0,
        }),
      ).toBe("keep");
    }
  });

  it("discards an old set-by-set session with no set done", () => {
    expect(
      openSessionFate({
        startedAtMs: OLD,
        nowMs: NOW,
        loggedBySets: true,
        doneSets: 0,
      }),
    ).toBe("discard");
  });

  it("keeps an old set-by-set session with sets done (it asks for the end time)", () => {
    expect(
      openSessionFate({
        startedAtMs: OLD,
        nowMs: NOW,
        loggedBySets: true,
        doneSets: 3,
      }),
    ).toBe("keep");
  });

  it("never discards an old timer session: it is offered for logging", () => {
    expect(
      openSessionFate({
        startedAtMs: OLD,
        nowMs: NOW,
        loggedBySets: false,
        doneSets: 0,
      }),
    ).toBe("unfinished");
  });
});

describe("unfinishedPrefillMinutes", () => {
  it("uses the planned length first", () => {
    expect(
      unfinishedPrefillMinutes({
        plannedMinutes: 45,
        timed: { rounds: 6, workSeconds: 180, restSeconds: 60 },
      }),
    ).toBe(45);
  });

  it("else the interval timer's length, without a rest after the last round", () => {
    // 6 × 3:00 + 5 × 1:00 = 23 min
    expect(
      unfinishedPrefillMinutes({
        plannedMinutes: null,
        timed: { rounds: 6, workSeconds: 180, restSeconds: 60 },
      }),
    ).toBe(23);
  });

  it("else a default for a stopwatch session", () => {
    expect(
      unfinishedPrefillMinutes({ plannedMinutes: null, timed: null }),
    ).toBe(STOPWATCH_DEFAULT_MINUTES);
  });
});

describe("startedDayText", () => {
  const today = "2026-12-09" as IsoDate;
  it("names yesterday, else the day", () => {
    expect(startedDayText("2026-12-08" as IsoDate, today)).toBe("yesterday");
    expect(startedDayText("2026-12-07" as IsoDate, today)).toBe("on Mon 7 Dec");
    expect(startedDayText(today, today)).toBe("today");
  });
});
