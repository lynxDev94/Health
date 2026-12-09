import { describe, expect, it } from "vitest";

import { avoidStreak, bestAvoidStreak } from "./avoid-streak";

describe("avoidStreak", () => {
  it("counts from the start date, including today", () => {
    expect(
      avoidStreak({
        startDate: "2026-12-09",
        slipDates: [],
        today: "2026-12-09",
      }),
    ).toBe(1);
    expect(
      avoidStreak({
        startDate: "2026-11-16",
        slipDates: [],
        today: "2026-12-08",
      }),
    ).toBe(23);
  });

  it("is 0 on the day of a slip", () => {
    expect(
      avoidStreak({
        startDate: "2026-11-01",
        slipDates: ["2026-12-09"],
        today: "2026-12-09",
      }),
    ).toBe(0);
  });

  it("counts days since the last slip", () => {
    expect(
      avoidStreak({
        startDate: "2026-11-01",
        slipDates: ["2026-11-20", "2026-12-01"],
        today: "2026-12-09",
      }),
    ).toBe(8);
  });

  it("ignores slips after today and before the start", () => {
    expect(
      avoidStreak({
        startDate: "2026-12-01",
        slipDates: ["2026-11-20", "2026-12-20"],
        today: "2026-12-09",
      }),
    ).toBe(9);
  });

  it("is 0 before the habit starts", () => {
    expect(
      avoidStreak({
        startDate: "2026-12-10",
        slipDates: [],
        today: "2026-12-09",
      }),
    ).toBe(0);
  });
});

describe("avoidStreak over long periods", () => {
  it("has no upper limit", () => {
    expect(
      avoidStreak({
        startDate: "2020-01-01",
        slipDates: [],
        today: "2026-12-07",
      }),
    ).toBe(2533);
  });
});

describe("bestAvoidStreak", () => {
  const startDate = "2026-11-01";
  const today = "2026-11-30";

  it("is the current run with no slips", () => {
    expect(bestAvoidStreak({ startDate, slipDates: [], today })).toBe(30);
  });

  it("finds the longest gap between slips", () => {
    // Clean Nov 1–9 (9 days), slip 10th, clean 11th–14th (4), slip 15th,
    // clean 16th–30th (15, the current run).
    expect(
      bestAvoidStreak({
        startDate,
        slipDates: ["2026-11-10", "2026-11-15"],
        today,
      }),
    ).toBe(15);
    expect(
      bestAvoidStreak({
        startDate,
        slipDates: ["2026-11-20", "2026-11-28"],
        today,
      }),
    ).toBe(19);
  });

  it("ignores slips outside the habit's life and counts a slip today as 0", () => {
    expect(
      bestAvoidStreak({
        startDate,
        slipDates: ["2026-10-20", "2026-12-05", today],
        today,
      }),
    ).toBe(29);
    expect(
      bestAvoidStreak({ startDate, slipDates: [], today: "2026-10-01" }),
    ).toBe(0);
  });
});
