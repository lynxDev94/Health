import { describe, expect, it } from "vitest";

import { mergeEstimate } from "./merge-estimate";
import type { ScanResponse } from "./schema";

type Item = ScanResponse["items"][number];

const chicken: Item = {
  name: "Chicken breast, grilled",
  grams: 150,
  per100: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
  confidence: "medium",
};
const oil: Item = {
  name: "Olive oil",
  grams: 10,
  per100: { kcal: 884, protein: 0, carbs: 0, fat: 100 },
  confidence: "low",
};

describe("mergeEstimate", () => {
  it("uses the estimated weight when the user gave none", () => {
    expect(mergeEstimate([chicken])).toEqual({
      grams: 150,
      per100: chicken.per100,
      confidence: "medium",
    });
  });

  it("keeps the amount the user entered", () => {
    expect(mergeEstimate([chicken], 300)?.grams).toBe(300);
  });

  it("takes the least sure part's confidence", () => {
    expect(mergeEstimate([chicken, oil])?.confidence).toBe("low");
  });

  it("caps the weight at the editor's maximum, keeping the per-100 g values", () => {
    const merged = mergeEstimate([
      { ...chicken, grams: 4000 },
      { ...chicken, grams: 4000 },
    ]);
    expect(merged?.grams).toBe(5000);
    expect(merged?.per100).toEqual(chicken.per100);
  });

  it("returns null when nothing was recognised", () => {
    expect(mergeEstimate([])).toBeNull();
  });
});
