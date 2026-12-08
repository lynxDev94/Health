import { describe, expect, it } from "vitest";

import { defaultSwapMinutes, swapOptions } from "./swap-options";

const routines = [
  {
    id: "r1",
    name: "Push day",
    type: "gym" as const,
    families: ["push" as const],
    exerciseCount: 4,
  },
  {
    id: "r2",
    name: "KB flow",
    type: "kettlebell" as const,
    families: ["hinge" as const],
    exerciseCount: 3,
  },
];

describe("swapOptions", () => {
  it("lists routines, timer types, move and rest", () => {
    const keys = swapOptions({
      routines,
      reason: null,
      nextRestDate: "2026-12-11",
      plannedRoutineId: null,
    }).map((o) => o.key);
    expect(keys).toEqual([
      "routine:r1",
      "routine:r2",
      "type:kettlebell",
      "type:boxing",
      "type:conditioning",
      "type:youtube",
      "type:mobility",
      "type:follow_along",
      "move",
      "rest",
    ]);
  });

  it("drops gym routines when the gym is busy or training at home", () => {
    for (const reason of ["gym_busy", "at_home"] as const) {
      const keys = swapOptions({
        routines,
        reason,
        nextRestDate: null,
        plannedRoutineId: null,
      }).map((o) => o.key);
      expect(keys).not.toContain("routine:r1");
      expect(keys).toContain("routine:r2");
      expect(keys).not.toContain("move");
    }
  });

  it("puts easy options first on low energy and leaves out the planned routine", () => {
    const keys = swapOptions({
      routines,
      reason: "low_energy",
      nextRestDate: null,
      plannedRoutineId: "r1",
    }).map((o) => o.key);
    expect(keys.slice(0, 4)).toEqual([
      "type:mobility",
      "type:follow_along",
      "type:youtube",
      "rest",
    ]);
    expect(keys).not.toContain("routine:r1");
  });
});

describe("defaultSwapMinutes", () => {
  it("is 20 when short on time, otherwise the closest to the plan", () => {
    expect(defaultSwapMinutes("short_on_time", 60)).toBe(20);
    expect(defaultSwapMinutes(null, 55)).toBe(60);
    expect(defaultSwapMinutes(null, 30)).toBe(35);
    expect(defaultSwapMinutes(null, null)).toBe(45);
  });
});
