import { describe, expect, it } from "vitest";

import { proteinReferenceWeight, proteinTarget } from "./protein-target";

describe("proteinTarget", () => {
  it("uses the goal weight when losing from far above it", () => {
    // 110 > 90 × 1.1, so 1.9 × 90 = 171 → 170
    expect(
      proteinTarget({ direction: "lose", currentKg: 110, goalKg: 90 }),
    ).toBe(170);
  });

  it("uses the current weight when close to the goal", () => {
    // 82 ≤ 80 × 1.1, so 1.9 × 82 = 155.8 → 155
    expect(
      proteinTarget({ direction: "lose", currentKg: 82, goalKg: 80 }),
    ).toBe(155);
  });

  it("is 1.7 g/kg at maintenance and 1.8 g/kg when gaining", () => {
    expect(
      proteinTarget({ direction: "maintain", currentKg: 70, goalKg: 70 }),
    ).toBe(120);
    expect(
      proteinTarget({ direction: "gain", currentKg: 70, goalKg: 75 }),
    ).toBe(125);
  });
});

describe("proteinReferenceWeight", () => {
  it("only switches to the goal weight for fat loss", () => {
    expect(proteinReferenceWeight("maintain", 110, 90)).toBe(110);
    expect(proteinReferenceWeight("lose", 99, 90)).toBe(99);
    expect(proteinReferenceWeight("lose", 99.1, 90)).toBe(90);
  });
});
