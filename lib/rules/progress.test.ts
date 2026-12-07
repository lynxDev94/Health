import { describe, expect, it } from "vitest";

import { percentOf, remaining } from "./progress";

describe("percentOf", () => {
  it("rounds to a whole percent", () => {
    expect(percentOf(1640, 2300)).toBe(71);
    expect(percentOf(96, 165)).toBe(58);
  });

  it("clamps to 0–100", () => {
    expect(percentOf(3000, 2300)).toBe(100);
    expect(percentOf(-5, 100)).toBe(0);
  });

  it("returns 0 for a missing target", () => {
    expect(percentOf(10, 0)).toBe(0);
    expect(percentOf(Number.NaN, 100)).toBe(0);
  });
});

describe("remaining", () => {
  it("is the gap to the target, never negative", () => {
    expect(remaining(1640, 2300)).toBe(660);
    expect(remaining(2500, 2300)).toBe(0);
  });
});

describe("remaining with bad input", () => {
  it("treats a non-finite or negative value as 0 eaten", () => {
    expect(remaining(Number.NaN, 2300)).toBe(2300);
    expect(remaining(-50, 2300)).toBe(2300);
  });

  it("is 0 without a valid target", () => {
    expect(remaining(100, 0)).toBe(0);
    expect(remaining(100, Number.NaN)).toBe(0);
  });
});
