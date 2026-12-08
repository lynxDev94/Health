import { describe, expect, it } from "vitest";

import { calorieFloor, calorieTarget } from "./calorie-target";

const base = {
  tdee: 3036,
  bmr: 2094,
  sex: "male" as const,
  deficitKcal: 500,
  adjustmentKcal: 0,
};

describe("calorieTarget", () => {
  it("subtracts the deficit for fat loss, rounded to 50", () => {
    expect(calorieTarget({ ...base, direction: "lose" })).toBe(2550);
    expect(
      calorieTarget({ ...base, direction: "lose", deficitKcal: 300 }),
    ).toBe(2750);
  });

  it("is TDEE at maintenance and TDEE + 250 for muscle gain", () => {
    expect(calorieTarget({ ...base, direction: "maintain" })).toBe(3050);
    expect(calorieTarget({ ...base, direction: "gain" })).toBe(3300);
  });

  it("adds accepted adjustments", () => {
    expect(
      calorieTarget({ ...base, direction: "lose", adjustmentKcal: -150 }),
    ).toBe(2400);
  });

  it("never goes below the floor", () => {
    expect(
      calorieTarget({
        tdee: 1700,
        bmr: 1300,
        sex: "female",
        direction: "lose",
        deficitKcal: 500,
        adjustmentKcal: -300,
      }),
    ).toBe(1300);
  });

  it("rejects a deficit outside 300–500", () => {
    expect(() =>
      calorieTarget({ ...base, direction: "lose", deficitKcal: 800 }),
    ).toThrow();
  });
});

describe("calorieFloor", () => {
  it("is the higher of BMR and the sex minimum, rounded up to 50", () => {
    expect(calorieFloor(1100, "female")).toBe(1200);
    expect(calorieFloor(1420, "male")).toBe(1500);
    expect(calorieFloor(2094, "male")).toBe(2100);
  });
});
