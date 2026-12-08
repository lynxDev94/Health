import { describe, expect, it } from "vitest";

import { activityFactor, tdee } from "./tdee";

describe("activityFactor", () => {
  it("adds 0.05 per training day to the daily-life base", () => {
    expect(activityFactor("desk", 0)).toBe(1.2);
    expect(activityFactor("desk", 5)).toBe(1.45);
    expect(activityFactor("on_feet", 3)).toBe(1.5);
    expect(activityFactor("physical", 4)).toBe(1.7);
  });

  it("counts at most 6 training days", () => {
    expect(activityFactor("desk", 7)).toBe(activityFactor("desk", 6));
  });

  it("rejects unknown levels and day counts", () => {
    expect(() => activityFactor("couch" as "desk", 3)).toThrow();
    expect(() => activityFactor("desk", 8)).toThrow();
  });
});

describe("tdee", () => {
  it("is BMR × factor", () => {
    expect(tdee(2000, 1.45)).toBe(2900);
  });
});
