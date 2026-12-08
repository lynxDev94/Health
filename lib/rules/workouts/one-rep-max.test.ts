import { describe, expect, it } from "vitest";

import { best1RM, epley1RM } from "./one-rep-max";

describe("epley1RM", () => {
  it("is weight × (1 + reps / 30), rounded to 0.5 kg", () => {
    expect(epley1RM(100, 5)).toBe(116.5);
    expect(epley1RM(60, 8)).toBe(76);
  });

  it("is the weight itself for a single", () => {
    expect(epley1RM(140, 1)).toBe(140);
  });

  it("is null for no weight, no reps or very high reps", () => {
    expect(epley1RM(0, 5)).toBeNull();
    expect(epley1RM(100, 0)).toBeNull();
    expect(epley1RM(40, 20)).toBeNull();
  });
});

describe("best1RM", () => {
  it("takes the best completed set and ignores unfinished ones", () => {
    expect(
      best1RM([
        { weightKg: 100, reps: 5, done: true },
        { weightKg: 105, reps: 3, done: true },
        { weightKg: 120, reps: 5, done: false },
      ]),
    ).toBe(116.5);
  });

  it("is null without a completed weighted set", () => {
    expect(best1RM([{ weightKg: null, reps: 10, done: true }])).toBeNull();
    expect(best1RM([])).toBeNull();
  });
});
