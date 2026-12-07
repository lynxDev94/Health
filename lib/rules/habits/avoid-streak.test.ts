import { describe, expect, it } from "vitest";

import { avoidStreak } from "./avoid-streak";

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
