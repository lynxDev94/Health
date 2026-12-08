import { describe, expect, it } from "vitest";

import { effortBand, effortText, loadText } from "./effort";

describe("effortBand", () => {
  it.each([
    [1, "Very easy"],
    [4, "Easy"],
    [5, "Moderate"],
    [8, "Hard"],
    [10, "All-out"],
  ])("puts %i in %s", (rpe, label) => {
    expect(effortBand(rpe).label).toBe(label);
  });

  it("rejects values outside 1–10", () => {
    expect(() => effortBand(0)).toThrow(RangeError);
    expect(() => effortBand(11)).toThrow(RangeError);
  });
});

describe("texts", () => {
  it("describes a picked value", () => {
    expect(effortText(7)).toBe("7 · Hard: 2–3 reps or minutes left in you");
  });

  it("explains the load sum", () => {
    expect(loadText(315, 45, 7)).toBe("Training load 315 (45 min × 7)");
  });
});
