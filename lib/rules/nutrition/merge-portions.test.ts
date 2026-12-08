import { describe, expect, it } from "vitest";

import { mergePortions } from "./merge-portions";

const chicken = {
  grams: 150,
  per100: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
};
const rice = {
  grams: 200,
  per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 },
};
const oil = {
  grams: 10,
  per100: { kcal: 884, protein: 0, carbs: 0, fat: 100 },
};

describe("mergePortions", () => {
  it("keeps a single food as it is", () => {
    expect(mergePortions([chicken])).toEqual(chicken);
  });

  it("weights each part's per-100 g values by its grams", () => {
    // (165·150 + 130·200 + 884·10) / 360 = 165.53 kcal; (31·150 + 2.7·200) / 360 = 14.42 g
    expect(mergePortions([chicken, rice, oil])).toEqual({
      grams: 360,
      per100: { kcal: 165.5, protein: 14.4, carbs: 15.6, fat: 4.4 },
    });
  });

  it("returns null when there is nothing to merge", () => {
    expect(mergePortions([])).toBeNull();
  });
});
