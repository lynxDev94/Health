import { describe, expect, it } from "vitest";

import { targetWeightOn } from "./target-pace";

const start = { date: "2026-10-19", weightKg: 110 };

describe("targetWeightOn", () => {
  it("moves at the pace from the start", () => {
    expect(
      targetWeightOn({
        start,
        paceKgPerWeek: -0.5,
        goalKg: 90,
        date: "2026-12-07",
      }),
    ).toBe(106.5);
  });

  it("stops at the goal", () => {
    expect(
      targetWeightOn({
        start,
        paceKgPerWeek: -0.5,
        goalKg: 108,
        date: "2026-12-07",
      }),
    ).toBe(108);
    expect(
      targetWeightOn({
        start: { date: "2026-10-19", weightKg: 70 },
        paceKgPerWeek: 0.25,
        goalKg: 71,
        date: "2027-03-01",
      }),
    ).toBe(71);
  });

  it("stays flat at maintenance", () => {
    expect(
      targetWeightOn({
        start,
        paceKgPerWeek: 0,
        goalKg: 110,
        date: "2026-12-07",
      }),
    ).toBe(110);
  });
});
