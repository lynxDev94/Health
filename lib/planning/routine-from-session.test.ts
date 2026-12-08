import { describe, expect, it } from "vitest";

import { routineFromSession } from "./routine-from-session";

describe("routineFromSession", () => {
  it("keeps the order and counts completed sets and the usual reps", () => {
    expect(
      routineFromSession([
        {
          exerciseId: "b",
          position: 3,
          targetReps: null,
          restSeconds: null,
          sets: [{ reps: 10, done: true }],
        },
        {
          exerciseId: "a",
          position: 1,
          targetReps: 8,
          restSeconds: 120,
          sets: [
            { reps: 8, done: true },
            { reps: 8, done: true },
            { reps: 6, done: true },
            { reps: 8, done: false },
          ],
        },
      ]),
    ).toEqual([
      {
        exerciseId: "a",
        position: 0,
        targetSets: 3,
        targetReps: 8,
        restSeconds: 120,
      },
      {
        exerciseId: "b",
        position: 1,
        targetSets: 1,
        targetReps: 10,
        restSeconds: null,
      },
    ]);
  });

  it("keeps an exercise with nothing completed as 3 sets of its target", () => {
    expect(
      routineFromSession([
        {
          exerciseId: "a",
          position: 0,
          targetReps: 12,
          restSeconds: null,
          sets: [{ reps: null, done: false }],
        },
      ])[0],
    ).toMatchObject({ targetSets: 3, targetReps: 12 });
  });

  it("breaks a reps tie toward the higher number", () => {
    expect(
      routineFromSession([
        {
          exerciseId: "a",
          position: 0,
          targetReps: null,
          restSeconds: null,
          sets: [
            { reps: 5, done: true },
            { reps: 8, done: true },
          ],
        },
      ])[0]?.targetReps,
    ).toBe(8);
  });
});
