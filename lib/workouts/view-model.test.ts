import { describe, expect, it } from "vitest";

import { DEFAULT_TARGET_SETS } from "./constants";
import {
  type ExerciseInput,
  type HistoryInput,
  buildExerciseView,
  summarise,
} from "./view-model";

const bench: ExerciseInput = {
  sessionExerciseId: "se1",
  exerciseId: "0025",
  name: "barbell bench press",
  slug: "barbell-bench-press",
  equipment: "barbell",
  movementPattern: "push_horizontal",
  muscles: ["pectorals", "triceps"],
  note: null,
  targetSets: 3,
  targetReps: 8,
  sets: [],
};

const lastWeek: HistoryInput = {
  sessionId: "old",
  date: "2026-12-01",
  startedAt: "2026-12-01T08:00:00Z",
  targetReps: 8,
  rpe: 7,
  sets: [
    { weightKg: 60, reps: 8, done: true },
    { weightKg: 60, reps: 8, done: true },
    { weightKg: 60, reps: 8, done: true },
  ],
};

describe("buildExerciseView", () => {
  it("shows last time, today's target and the previous set per row", () => {
    const view = buildExerciseView(
      {
        ...bench,
        sets: [{ id: "s1", setNumber: 1, weightKg: 62.5, reps: 8, done: true }],
      },
      [lastWeek],
      "now",
    );
    expect(view.lastTime).toBe("3×8 @ 60 kg");
    expect(view.target).toMatchObject({
      weightKg: 62.5,
      reps: 8,
      delta: "+2.5",
    });
    expect(view.sets[0]?.previous).toBe("60 × 8");
    expect(view.doneSets).toBe(1);
    expect(view.plan).toBe("3 × 8 · 62.5 kg");
    expect(view.subtitle).toBe("Barbell · pectorals, triceps");
  });

  it("pre-fills a new set from the last set, else from the target", () => {
    expect(buildExerciseView(bench, [lastWeek], "now").suggested).toEqual({
      weightKg: 62.5,
      reps: 8,
    });
    const withSet = buildExerciseView(
      {
        ...bench,
        sets: [{ id: "s1", setNumber: 1, weightKg: 60, reps: 6, done: true }],
      },
      [lastWeek],
      "now",
    );
    expect(withSet.suggested).toEqual({ weightKg: 60, reps: 6 });
  });

  it("works without history", () => {
    const view = buildExerciseView(bench, [], "now");
    expect(view.lastTime).toBeNull();
    expect(view.target).toBeNull();
    expect(view.suggested).toEqual({ weightKg: null, reps: 8 });
  });

  it("counts the planned sets, or more when more were logged", () => {
    expect(buildExerciseView(bench, [], "now").targetSets).toBe(3);
    expect(
      buildExerciseView({ ...bench, targetSets: null }, [], "now").targetSets,
    ).toBe(DEFAULT_TARGET_SETS);
    const fourLogged = Array.from({ length: 4 }, (_, i) => ({
      id: `s${i}`,
      setNumber: i + 1,
      weightKg: 60,
      reps: 8,
      done: true,
    }));
    expect(
      buildExerciseView({ ...bench, sets: fourLogged }, [], "now").targetSets,
    ).toBe(4);
  });

  it("offers the kettlebell alternative", () => {
    const view = buildExerciseView(
      { ...bench, equipment: "kettlebell", targetReps: 10 },
      [
        {
          ...lastWeek,
          targetReps: 10,
          sets: [{ weightKg: 16, reps: 10, done: true }],
        },
      ],
      "now",
    );
    expect(view.target).toMatchObject({
      weightKg: 20,
      delta: "+4",
      alternative: "or 16 kg × 12",
    });
  });
});

describe("summarise", () => {
  it("handles bodyweight sets", () => {
    expect(summarise([{ weightKg: null, reps: 10, done: true }])).toBe("1×10");
    expect(summarise([{ weightKg: 20, reps: 10, done: false }])).toBeNull();
  });
});
