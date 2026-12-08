import { describe, expect, it } from "vitest";

import { per100FromPortion, scalePer100 } from "./portion";

const chicken = { kcal: 165, protein: 31, carbs: 0, fat: 3.6 };

describe("scalePer100", () => {
  it("scales per-100 g values to the grams eaten", () => {
    expect(scalePer100(chicken, 150)).toEqual({
      kcal: 247.5,
      protein: 46.5,
      carbs: 0,
      fat: 5.4,
    });
  });

  it("is zero for zero grams and rejects negatives", () => {
    expect(scalePer100(chicken, 0).kcal).toBe(0);
    expect(() => scalePer100(chicken, -10)).toThrow();
  });
});

describe("per100FromPortion", () => {
  it("turns a portion into per-100 g values", () => {
    expect(
      per100FromPortion({ kcal: 500, protein: 20, carbs: 60, fat: 15 }, 250),
    ).toEqual({ kcal: 200, protein: 8, carbs: 24, fat: 6 });
  });

  it("round-trips through scalePer100", () => {
    const per100 = per100FromPortion(
      { kcal: 90, protein: 0, carbs: 0, fat: 10 },
      10,
    );
    expect(scalePer100(per100, 10)).toEqual({
      kcal: 90,
      protein: 0,
      carbs: 0,
      fat: 10,
    });
  });

  it("rejects zero grams", () => {
    expect(() => per100FromPortion(chicken, 0)).toThrow();
  });
});
