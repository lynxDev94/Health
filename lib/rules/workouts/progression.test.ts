import { describe, expect, it } from "vitest";

import {
  type PastSession,
  nextBell,
  nextTarget,
  previousBell,
} from "./progression";

const session = (
  weightKg: number,
  reps: number[],
  targetReps: number | null = 8,
  rpe: number | null = 7,
): PastSession => ({
  targetReps,
  rpe,
  sets: reps.map((r) => ({ weightKg, reps: r, done: true })),
});

const barbell = { lowerBody: false, kettlebell: false };

describe("nextTarget", () => {
  it("adds 2.5 kg upper body when every set hit the target", () => {
    expect(
      nextTarget({ ...barbell, history: [session(60, [8, 8, 8])] }),
    ).toEqual({
      reason: "increase",
      from: { weightKg: 60, reps: 8 },
      target: { weightKg: 62.5, reps: 8 },
      alternative: null,
    });
  });

  it("adds 5 kg lower body", () => {
    expect(
      nextTarget({
        lowerBody: true,
        kettlebell: false,
        history: [session(100, [5, 5, 5], 5)],
      })?.target,
    ).toEqual({ weightKg: 105, reps: 5 });
  });

  it("keeps the weight after missed reps", () => {
    expect(
      nextTarget({ ...barbell, history: [session(60, [8, 7, 6])] }),
    ).toMatchObject({
      reason: "repeat",
      target: { weightKg: 60, reps: 8 },
    });
  });

  it("counts an unfinished set as a miss", () => {
    const last: PastSession = {
      targetReps: 8,
      rpe: 7,
      sets: [
        { weightKg: 60, reps: 8, done: true },
        { weightKg: 60, reps: 8, done: false },
      ],
    };
    expect(nextTarget({ ...barbell, history: [last] })?.reason).toBe("repeat");
  });

  it("deloads about 10 % after missing twice in a row at the same weight", () => {
    expect(
      nextTarget({
        ...barbell,
        history: [session(80, [8, 6]), session(80, [7, 6])],
      }),
    ).toMatchObject({ reason: "deload", target: { weightKg: 72.5, reps: 8 } });
  });

  it("does not deload when the earlier miss was at another weight", () => {
    expect(
      nextTarget({
        ...barbell,
        history: [session(80, [8, 6]), session(77.5, [7, 6])],
      })?.reason,
    ).toBe("repeat");
  });

  it("deloads after RPE 9 or more, even when the reps were hit", () => {
    expect(
      nextTarget({ ...barbell, history: [session(100, [5, 5, 5], 5, 9)] }),
    ).toMatchObject({ reason: "deload", target: { weightKg: 90, reps: 5 } });
  });

  it("uses the first working set's reps when no target was set", () => {
    expect(
      nextTarget({ ...barbell, history: [session(50, [10, 10], null)] })
        ?.target,
    ).toEqual({
      weightKg: 52.5,
      reps: 10,
    });
  });

  it("judges the heaviest weight only (warm-ups do not count)", () => {
    const last: PastSession = {
      targetReps: 5,
      rpe: 7,
      sets: [
        { weightKg: 40, reps: 3, done: true },
        { weightKg: 80, reps: 5, done: true },
        { weightKg: 80, reps: 5, done: true },
      ],
    };
    expect(nextTarget({ ...barbell, history: [last] })?.target.weightKg).toBe(
      82.5,
    );
  });

  it("is null without history or without a weighted set", () => {
    expect(nextTarget({ ...barbell, history: [] })).toBeNull();
    expect(
      nextTarget({
        ...barbell,
        history: [
          {
            targetReps: 10,
            rpe: 6,
            sets: [{ weightKg: null, reps: 10, done: true }],
          },
        ],
      }),
    ).toBeNull();
  });

  it("misses when every set falls short of the saved target, even by the same amount", () => {
    expect(
      nextTarget({ ...barbell, history: [session(62.5, [6, 6, 6], 8)] }),
    ).toMatchObject({ reason: "repeat", target: { weightKg: 62.5, reps: 8 } });
  });

  it("rounds a deload to 2.5 kg but always at least one step lighter", () => {
    const deloadFrom = (kg: number) =>
      nextTarget({ ...barbell, history: [session(kg, [5], 5, 9)] });
    expect(deloadFrom(7)).toMatchObject({
      reason: "deload",
      target: { weightKg: 5 },
    });
    expect(deloadFrom(102.5)).toMatchObject({ target: { weightKg: 92.5 } });
    expect(deloadFrom(80)).toMatchObject({ target: { weightKg: 72.5 } });
    // Nothing lighter to go to: repeat instead of a fake "deload".
    expect(deloadFrom(2.5)).toMatchObject({
      reason: "repeat",
      target: { weightKg: 2.5 },
    });
    expect(deloadFrom(1)).toMatchObject({
      reason: "repeat",
      target: { weightKg: 1 },
    });
  });

  it("ignores a heavier set that was never done", () => {
    const last: PastSession = {
      targetReps: 8,
      rpe: 7,
      sets: [
        { weightKg: 60, reps: 8, done: true },
        { weightKg: 60, reps: 8, done: true },
        { weightKg: 100, reps: 8, done: false },
      ],
    };
    expect(nextTarget({ ...barbell, history: [last] })).toMatchObject({
      reason: "increase",
      target: { weightKg: 62.5 },
    });
  });

  it("deloads at RPE 9 but not at RPE 8", () => {
    expect(
      nextTarget({ ...barbell, history: [session(100, [5, 5], 5, 8)] })?.reason,
    ).toBe("increase");
    expect(
      nextTarget({ ...barbell, history: [session(100, [5, 5], 5, 9)] })?.reason,
    ).toBe("deload");
  });

  describe("kettlebell", () => {
    const kb = { lowerBody: true, kettlebell: true };

    it("moves to the next bell, with +2 reps on the same bell as the alternative", () => {
      expect(
        nextTarget({ ...kb, history: [session(16, [10, 10, 10], 10)] }),
      ).toEqual({
        reason: "increase",
        from: { weightKg: 16, reps: 10 },
        target: { weightKg: 20, reps: 10 },
        alternative: { weightKg: 16, reps: 12 },
      });
    });

    it("repeats on the lightest bell instead of a no-op deload", () => {
      expect(
        nextTarget({ ...kb, history: [session(4, [8], 8, 9)] }),
      ).toMatchObject({ reason: "repeat", target: { weightKg: 4 } });
    });

    it("drops one bell on a deload", () => {
      expect(
        nextTarget({
          ...kb,
          history: [session(24, [8, 6], 8), session(24, [7, 6], 8)],
        })?.target,
      ).toEqual({ weightKg: 20, reps: 8 });
    });
  });
});

describe("bell sizes", () => {
  it("steps in 4 kg", () => {
    expect(nextBell(16)).toBe(20);
    expect(nextBell(18)).toBe(20);
    expect(previousBell(16)).toBe(12);
    expect(previousBell(18)).toBe(16);
    expect(previousBell(4)).toBe(4);
    expect(nextBell(6)).toBe(8);
    expect(nextBell(3)).toBe(4);
    expect(previousBell(10)).toBe(8);
  });
});
