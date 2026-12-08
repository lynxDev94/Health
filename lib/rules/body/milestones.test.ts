import { describe, expect, it } from "vitest";

import { goalProgress, milestoneMarks, milestonesReached } from "./milestones";

describe("milestoneMarks", () => {
  it("marks every 5 kg between start and goal, nearest the start first", () => {
    expect(milestoneMarks(110, 90)).toEqual([105, 100, 95]);
    expect(milestoneMarks(108.3, 92)).toEqual([105, 100, 95]);
  });

  it("works upwards for weight gain", () => {
    expect(milestoneMarks(68, 81)).toEqual([70, 75, 80]);
  });

  it("is empty when start and goal are within 5 kg", () => {
    expect(milestoneMarks(84, 81)).toEqual([]);
  });
});

describe("goalProgress", () => {
  it("is the share of the way to the goal, clamped to 0–1", () => {
    expect(goalProgress(110, 108.2, 90)).toBeCloseTo(0.09);
    expect(goalProgress(110, 111, 90)).toBe(0);
    expect(goalProgress(110, 89, 90)).toBe(1);
  });
});

describe("milestonesReached", () => {
  it("lists the marks passed", () => {
    expect(milestonesReached(110, 99.5, 90)).toEqual([105, 100]);
    expect(milestonesReached(68, 75, 81)).toEqual([70, 75]);
  });
});
