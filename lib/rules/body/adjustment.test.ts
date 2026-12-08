import { describe, expect, it } from "vitest";

import { suggestAdjustment } from "./adjustment";
import { weeklySeries } from "./weight-trend";

const weekly = (start: string, weights: number[]) => {
  const first = Date.parse(`${start}T00:00:00Z`);
  return weeklySeries(
    weights.map((weightKg, i) => ({
      date: new Date(first + i * 7 * 86_400_000).toISOString().slice(0, 10),
      weightKg,
    })),
  );
};

const base = {
  direction: "lose" as const,
  firstWeighIn: "2026-11-02",
  lastCheckin: null,
  today: "2026-12-08",
  currentKcal: 2550,
  floorKcal: 2100,
  adjustmentKcal: 0,
};

describe("suggestAdjustment", () => {
  it("suggests 150 kcal less after a 3-week stall", () => {
    // Mondays 2 Nov … 7 Dec: flat for the last three weeks
    const series = weekly(
      "2026-11-02",
      [110, 109.4, 109.0, 109.1, 108.9, 109.0],
    );
    expect(suggestAdjustment({ ...base, series })).toEqual({
      kind: "stall",
      deltaKcal: -150,
    });
  });

  it("suggests eating more when losing over 1 % a week", () => {
    const series = weekly("2026-11-02", [110, 109.5, 109, 108.5, 107, 105.5]);
    expect(suggestAdjustment({ ...base, series })).toEqual({
      kind: "too_fast",
      deltaKcal: 150,
    });
  });

  it("says nothing when the trend is on track", () => {
    const series = weekly("2026-11-02", [110, 109.5, 109, 108.5, 108, 107.5]);
    expect(suggestAdjustment({ ...base, series })).toBeNull();
  });

  it("waits 28 days after the last check-in", () => {
    const series = weekly(
      "2026-11-02",
      [110, 109.4, 109.0, 109.1, 108.9, 109.0],
    );
    expect(
      suggestAdjustment({ ...base, series, lastCheckin: "2026-11-20" }),
    ).toBeNull();
  });

  it("only applies to fat loss", () => {
    const series = weekly(
      "2026-11-02",
      [110, 109.4, 109.0, 109.1, 108.9, 109.0],
    );
    expect(
      suggestAdjustment({ ...base, series, direction: "maintain" }),
    ).toBeNull();
  });

  it("never cuts below the floor", () => {
    const series = weekly(
      "2026-11-02",
      [110, 109.4, 109.0, 109.1, 108.9, 109.0],
    );
    expect(
      suggestAdjustment({
        ...base,
        series,
        currentKcal: 2200,
        floorKcal: 2100,
      }),
    ).toEqual({ kind: "stall", deltaKcal: -100 });
    expect(
      suggestAdjustment({
        ...base,
        series,
        currentKcal: 2100,
        floorKcal: 2100,
      }),
    ).toBeNull();
  });

  it("stays within the ±600 kcal adjustment cap", () => {
    const stall = weekly(
      "2026-11-02",
      [110, 109.4, 109.0, 109.1, 108.9, 109.0],
    );
    expect(
      suggestAdjustment({ ...base, series: stall, adjustmentKcal: -500 }),
    ).toEqual({ kind: "stall", deltaKcal: -100 });
    expect(
      suggestAdjustment({ ...base, series: stall, adjustmentKcal: -600 }),
    ).toBeNull();
    const fast = weekly("2026-11-02", [110, 109.5, 109, 108.5, 107, 105.5]);
    expect(
      suggestAdjustment({ ...base, series: fast, adjustmentKcal: 500 }),
    ).toEqual({ kind: "too_fast", deltaKcal: 100 });
    expect(
      suggestAdjustment({ ...base, series: fast, adjustmentKcal: 600 }),
    ).toBeNull();
  });

  it("needs a recent weigh-in", () => {
    const series = weekly("2026-10-12", [110, 109.4, 109.0, 109.1, 108.9]);
    expect(
      suggestAdjustment({ ...base, firstWeighIn: "2026-10-12", series }),
    ).toBeNull();
  });
});
