import { describe, expect, it } from "vitest";

import { bestDailyStreak, dailyStreak } from "./daily-streak";

const base = { startDate: "2026-11-01", today: "2026-12-09" }; // Wed

describe("dailyStreak", () => {
  it("is 0 with nothing done", () => {
    expect(dailyStreak({ ...base, doneDates: [] })).toBe(0);
  });

  it("counts consecutive days ending today", () => {
    expect(
      dailyStreak({
        ...base,
        doneDates: ["2026-12-07", "2026-12-08", "2026-12-09"],
      }),
    ).toBe(3);
  });

  it("does not break while today is still open", () => {
    expect(
      dailyStreak({ ...base, doneDates: ["2026-12-07", "2026-12-08"] }),
    ).toBe(2);
  });

  it("breaks on a missed day", () => {
    expect(
      dailyStreak({
        ...base,
        doneDates: ["2026-12-05", "2026-12-07", "2026-12-08"],
      }),
    ).toBe(2);
  });

  it("does not count before the start date", () => {
    expect(
      dailyStreak({
        doneDates: ["2026-12-07", "2026-12-08", "2026-12-09"],
        startDate: "2026-12-08",
        today: "2026-12-09",
      }),
    ).toBe(2);
  });

  it("skips unscheduled days for set-day habits", () => {
    // Mon/Wed/Fri habit: Fri 4th, Mon 7th, Wed 9th done -> 3 (weekend + Tue skipped)
    expect(
      dailyStreak({
        ...base,
        weekdays: [1, 3, 5],
        doneDates: ["2026-12-04", "2026-12-07", "2026-12-09"],
      }),
    ).toBe(3);
  });

  it("rejects invalid input", () => {
    expect(() => dailyStreak({ ...base, doneDates: ["nope"] })).toThrow();
    expect(() =>
      dailyStreak({ ...base, doneDates: [], weekdays: [8] }),
    ).toThrow();
  });
});

describe("bestDailyStreak", () => {
  it("finds the longest run", () => {
    expect(
      bestDailyStreak({
        ...base,
        doneDates: [
          "2026-11-10",
          "2026-11-11",
          "2026-11-12",
          "2026-11-13",
          "2026-12-08",
          "2026-12-09",
        ],
      }),
    ).toBe(4);
  });

  it("is 0 with nothing done", () => {
    expect(bestDailyStreak({ ...base, doneDates: [] })).toBe(0);
  });
});
