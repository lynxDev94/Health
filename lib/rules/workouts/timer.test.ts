import { describe, expect, it } from "vitest";

import { buildSchedule, stateAt, totalMs } from "./timer";

describe("buildSchedule", () => {
  it("alternates work and rest with no rest after the last round", () => {
    const schedule = buildSchedule({
      rounds: 3,
      workSeconds: 180,
      restSeconds: 60,
    });
    expect(schedule.map((p) => `${p.kind}${p.round}`)).toEqual([
      "work1",
      "rest1",
      "work2",
      "rest2",
      "work3",
    ]);
    expect(totalMs(schedule)).toBe((3 * 180 + 2 * 60) * 1000);
  });

  it("skips rest phases when rest is 0", () => {
    const schedule = buildSchedule({
      rounds: 2,
      workSeconds: 40,
      restSeconds: 0,
    });
    expect(schedule.map((p) => p.kind)).toEqual(["work", "work"]);
  });

  it("rejects invalid configs", () => {
    expect(() =>
      buildSchedule({ rounds: 0, workSeconds: 40, restSeconds: 20 }),
    ).toThrow();
  });
});

describe("stateAt", () => {
  const schedule = buildSchedule({
    rounds: 2,
    workSeconds: 40,
    restSeconds: 20,
  });

  it("finds the phase and the time left", () => {
    expect(stateAt(schedule, 0)).toMatchObject({
      done: false,
      index: 0,
      remainingMs: 40_000,
    });
    expect(stateAt(schedule, 45_000)).toMatchObject({
      done: false,
      phase: { kind: "rest", round: 1 },
      remainingMs: 15_000,
    });
  });

  it("warns in the last 10 seconds of a work phase only", () => {
    expect(stateAt(schedule, 31_000)).toMatchObject({ warning: true });
    expect(stateAt(schedule, 29_000)).toMatchObject({ warning: false });
    expect(stateAt(schedule, 55_000)).toMatchObject({ warning: false });
  });

  it("is done at the end", () => {
    expect(stateAt(schedule, 100_000)).toEqual({ done: true });
  });
});
