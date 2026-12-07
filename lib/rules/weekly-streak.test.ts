import { describe, expect, it } from "vitest";

import { weeklyStreak } from "./weekly-streak";

// Mon 2026-12-07 is in ISO week 50 of 2026.
const TODAY = "2026-12-09"; // Wednesday

describe("weeklyStreak", () => {
  it("is 0 with no completions", () => {
    expect(
      weeklyStreak({ completedDates: [], targetPerWeek: 2, today: TODAY }),
    ).toBe(0);
  });

  it("counts the current week once the target is met", () => {
    expect(
      weeklyStreak({
        completedDates: ["2026-12-07", "2026-12-08"],
        targetPerWeek: 2,
        today: TODAY,
      }),
    ).toBe(1);
  });

  it("does not break the streak while the current week is still in progress", () => {
    expect(
      weeklyStreak({
        completedDates: ["2026-12-07", "2026-11-30", "2026-12-02"],
        targetPerWeek: 2,
        today: TODAY,
      }),
    ).toBe(1);
  });

  it("counts consecutive met weeks back from the current week", () => {
    expect(
      weeklyStreak({
        completedDates: [
          "2026-12-07",
          "2026-12-09",
          "2026-11-30",
          "2026-12-06",
          "2026-11-23",
          "2026-11-29",
        ],
        targetPerWeek: 2,
        today: TODAY,
      }),
    ).toBe(3);
  });

  it("stops at the first week that missed the target", () => {
    expect(
      weeklyStreak({
        completedDates: [
          "2026-11-30",
          "2026-12-01",
          // week of 2026-11-23 missed (only one day)
          "2026-11-24",
          "2026-11-16",
          "2026-11-17",
        ],
        targetPerWeek: 2,
        today: TODAY,
      }),
    ).toBe(1);
  });

  it("counts several completions on the same day only once", () => {
    expect(
      weeklyStreak({
        completedDates: ["2026-12-07", "2026-12-07", "2026-12-07"],
        targetPerWeek: 2,
        today: TODAY,
      }),
    ).toBe(0);
  });

  it("ignores dates after today", () => {
    expect(
      weeklyStreak({
        completedDates: ["2026-12-07", "2026-12-12"],
        targetPerWeek: 2,
        today: TODAY,
      }),
    ).toBe(0);
  });

  it("follows ISO weeks across the year boundary", () => {
    // 2026-12-28 (Mon) to 2027-01-03 (Sun) is ISO week 53 of 2026.
    expect(
      weeklyStreak({
        completedDates: ["2026-12-29", "2027-01-02", "2027-01-04"],
        targetPerWeek: 2,
        today: "2027-01-05",
      }),
    ).toBe(1);
    expect(
      weeklyStreak({
        completedDates: [
          "2026-12-29",
          "2027-01-02",
          "2027-01-04",
          "2027-01-05",
        ],
        targetPerWeek: 2,
        today: "2027-01-05",
      }),
    ).toBe(2);
  });

  it("rejects invalid input", () => {
    expect(() =>
      weeklyStreak({
        completedDates: ["2026-13-01"],
        targetPerWeek: 2,
        today: TODAY,
      }),
    ).toThrow();
    expect(() =>
      weeklyStreak({ completedDates: [], targetPerWeek: 0, today: TODAY }),
    ).toThrow();
    expect(() =>
      weeklyStreak({
        completedDates: [],
        targetPerWeek: 2,
        today: "09/12/2026",
      }),
    ).toThrow();
  });
});
