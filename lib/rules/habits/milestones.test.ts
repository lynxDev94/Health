import { describe, expect, it } from "vitest";

import { amountProgress } from "./amount-progress";
import { challengeProgress, nextMilestone } from "./milestones";

describe("nextMilestone", () => {
  it("matches the design: 23 days -> 30, 7 to go, 77%", () => {
    expect(nextMilestone({ days: 23 })).toEqual({
      milestone: 30,
      remaining: 7,
      percent: 77,
    });
  });

  it("starts at the first milestone", () => {
    expect(nextMilestone({ days: 0 })).toEqual({
      milestone: 1,
      remaining: 1,
      percent: 0,
    });
  });

  it("moves on once a milestone is reached", () => {
    expect(nextMilestone({ days: 30 }).milestone).toBe(60);
  });

  it("includes the challenge length", () => {
    expect(nextMilestone({ days: 15, challengeDays: 21 }).milestone).toBe(21);
  });

  it("continues yearly after 365 and never shows 100% early", () => {
    expect(nextMilestone({ days: 400 }).milestone).toBe(730);
    expect(nextMilestone({ days: 364 }).percent).toBe(99);
  });
});

describe("challengeProgress", () => {
  it("reports day n of N", () => {
    expect(challengeProgress({ daysCompleted: 12, challengeDays: 30 })).toEqual(
      {
        day: 12,
        total: 30,
        percent: 40,
        complete: false,
      },
    );
  });

  it("caps at the challenge length and marks it complete", () => {
    expect(challengeProgress({ daysCompleted: 45, challengeDays: 30 })).toEqual(
      {
        day: 30,
        total: 30,
        percent: 100,
        complete: true,
      },
    );
  });
});

describe("amountProgress", () => {
  it("matches the design: 5,240 of 8,000 is 66% and not done", () => {
    expect(amountProgress({ value: 5240, target: 8000 })).toEqual({
      value: 5240,
      target: 8000,
      percent: 66,
      done: false,
      remaining: 2760,
    });
  });

  it("is done at or over the target", () => {
    expect(amountProgress({ value: 8000, target: 8000 }).done).toBe(true);
    expect(amountProgress({ value: 9000, target: 8000 }).percent).toBe(100);
  });

  it("rejects a non-positive target", () => {
    expect(() => amountProgress({ value: 1, target: 0 })).toThrow();
  });
});
