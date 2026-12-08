import { describe, expect, it } from "vitest";

import { dailyTargets, type TargetProfile } from "./daily-targets";

const designExample: TargetProfile = {
  sex: "male",
  birthYear: 1995,
  heightCm: 183,
  activityLevel: "desk",
  trainingDays: 5,
  goalDirection: "lose",
  goalWeightKg: 90,
  deficitKcal: 500,
  adjustmentKcal: 0,
};

describe("dailyTargets", () => {
  it("matches the onboarding design example", () => {
    const targets = dailyTargets(designExample, 110, "2026-12-08");
    expect(targets).toEqual({
      kcal: 2550,
      proteinG: 170,
      bmr: 2094,
      tdee: 3036,
      floorKcal: 2100,
      paceKgPerWeek: -0.44,
    });
  });

  it("has no pace at maintenance", () => {
    const targets = dailyTargets(
      { ...designExample, goalDirection: "maintain" },
      110,
      "2026-12-08",
    );
    expect(targets.paceKgPerWeek).toBe(0);
    expect(targets.kcal).toBe(3050);
  });

  it("gains about 0.23 kg a week with the surplus", () => {
    const targets = dailyTargets(
      { ...designExample, goalDirection: "gain", goalWeightKg: 115 },
      110,
      "2026-12-08",
    );
    expect(targets.paceKgPerWeek).toBeCloseTo(0.24, 1);
  });
});
