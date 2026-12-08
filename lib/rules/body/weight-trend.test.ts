import { describe, expect, it } from "vitest";

import {
  averageWeeklyChange,
  trendSummary,
  weeklySeries,
} from "./weight-trend";

describe("weeklySeries", () => {
  it("keeps the latest weigh-in of each ISO week, oldest first", () => {
    expect(
      weeklySeries([
        { date: "2026-12-08", weightKg: 108.0 },
        { date: "2026-11-30", weightKg: 109.0 },
        { date: "2026-12-07", weightKg: 108.2 },
        { date: "2026-12-03", weightKg: 108.6 },
      ]),
    ).toEqual([
      { date: "2026-12-03", weightKg: 108.6, weekStart: "2026-11-30" },
      { date: "2026-12-08", weightKg: 108.0, weekStart: "2026-12-07" },
    ]);
  });

  it("is empty without weigh-ins", () => {
    expect(weeklySeries([])).toEqual([]);
  });
});

describe("trendSummary", () => {
  it("gives the change from last week and since the start", () => {
    const series = weeklySeries([
      { date: "2026-10-19", weightKg: 110 },
      { date: "2026-11-30", weightKg: 108.6 },
      { date: "2026-12-07", weightKg: 108.2 },
    ]);
    expect(trendSummary(series)).toMatchObject({
      weekChangeKg: -0.4,
      sinceStartKg: -1.8,
    });
  });

  it("has no week change when last week is missing", () => {
    const series = weeklySeries([
      { date: "2026-11-23", weightKg: 109 },
      { date: "2026-12-07", weightKg: 108.2 },
    ]);
    expect(trendSummary(series)?.weekChangeKg).toBeNull();
  });

  it("is null without weigh-ins", () => {
    expect(trendSummary([])).toBeNull();
  });
});

describe("averageWeeklyChange", () => {
  it("divides by the real number of weeks between the points", () => {
    const series = weeklySeries([
      { date: "2026-11-09", weightKg: 110 },
      { date: "2026-11-23", weightKg: 109 },
      { date: "2026-12-07", weightKg: 108 },
    ]);
    // 2 kg over 4 weeks
    expect(averageWeeklyChange(series, 2)).toBe(-0.5);
  });

  it("is null without enough points", () => {
    expect(
      averageWeeklyChange(
        weeklySeries([{ date: "2026-12-07", weightKg: 1 }]),
        1,
      ),
    ).toBeNull();
  });
});
