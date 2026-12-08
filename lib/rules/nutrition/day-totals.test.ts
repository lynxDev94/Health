import { describe, expect, it } from "vitest";

import { sumMacros, ZERO_MACROS } from "./day-totals";

describe("sumMacros", () => {
  it("adds items up", () => {
    expect(
      sumMacros([
        { kcal: 247.5, protein: 46.5, carbs: 0, fat: 5.4 },
        { kcal: 260, protein: 5.4, carbs: 56, fat: 0.6 },
        { kcal: 0.1, protein: 0.2, carbs: 0.1, fat: 0 },
      ]),
    ).toEqual({ kcal: 507.6, protein: 52.1, carbs: 56.1, fat: 6 });
  });

  it("is zero for no items", () => {
    expect(sumMacros([])).toEqual(ZERO_MACROS);
  });
});
