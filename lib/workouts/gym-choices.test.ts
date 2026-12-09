import { describe, expect, it } from "vitest";

import { buildGymChoices, hasGymChoices } from "./gym-choices";

const push = {
  id: "r-push",
  name: "Push day",
  type: "gym" as const,
  exercises: [{}, {}, {}] as never[],
  families: ["push" as const],
};
const legs = {
  id: "r-legs",
  name: "Legs",
  type: "gym" as const,
  exercises: [{}] as never[],
  families: [],
};
const bells = {
  id: "r-kb",
  name: "Bells",
  type: "kettlebell" as const,
  exercises: [{}] as never[],
  families: [],
};

const plannedPush = {
  id: "p1",
  type: "gym",
  title: null,
  routineId: "r-push",
  routineName: "Push day",
  routineExercises: [{}, {}, {}],
};

describe("buildGymChoices", () => {
  it("puts today's planned routine first and leaves it out of the list", () => {
    const choices = buildGymChoices({
      planned: plannedPush,
      routines: [push, legs],
    });
    expect(choices.planned).toEqual({
      id: "p1",
      name: "Push day",
      detail: "3 exercises",
    });
    expect(choices.routines.map((r) => r.id)).toEqual(["r-legs"]);
    expect(choices.routines[0]?.detail).toBe("1 exercise");
  });

  it("lists only gym routines, with their muscle groups", () => {
    const choices = buildGymChoices({
      planned: undefined,
      routines: [push, bells],
    });
    expect(choices.planned).toBeNull();
    expect(choices.routines).toEqual([
      { id: "r-push", name: "Push day", detail: "3 exercises · Push" },
    ]);
  });

  it("ignores a plan that isn't a gym session", () => {
    const choices = buildGymChoices({
      planned: { ...plannedPush, type: "boxing", routineId: null },
      routines: [],
    });
    expect(hasGymChoices(choices)).toBe(false);
  });

  it("offers a planned gym session without a routine", () => {
    const choices = buildGymChoices({
      planned: {
        ...plannedPush,
        title: "Upper body",
        routineId: null,
        routineName: null,
        routineExercises: [],
      },
      routines: [],
    });
    expect(choices.planned?.name).toBe("Upper body");
    expect(choices.planned?.detail).toBe("Planned session");
    expect(hasGymChoices(choices)).toBe(true);
  });
});
