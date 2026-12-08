import { describe, expect, it } from "vitest";

import { startTargetKg } from "./start-targets";

const hit = {
  targetReps: 8,
  rpe: 7,
  sets: [
    { weightKg: 60, reps: 8, done: true },
    { weightKg: 60, reps: 8, done: true },
  ],
};

describe("startTargetKg", () => {
  it("is the progression target", () => {
    expect(
      startTargetKg({
        history: [hit],
        movementPattern: "push_horizontal",
        equipment: "barbell",
        lighten: null,
      }),
    ).toBe(62.5);
  });

  it("lightens only the family the swap asked for", () => {
    expect(
      startTargetKg({
        history: [hit],
        movementPattern: "hinge",
        equipment: "barbell",
        lighten: { family: "hinge", pct: 70 },
      }),
    ).toBe(45); // 65 × 0.7 = 45.5 → 45
    expect(
      startTargetKg({
        history: [hit],
        movementPattern: "push_horizontal",
        equipment: "barbell",
        lighten: { family: "hinge", pct: 70 },
      }),
    ).toBe(62.5);
  });

  it("drops a kettlebell one size when lightened", () => {
    expect(
      startTargetKg({
        history: [
          {
            targetReps: 10,
            rpe: 7,
            sets: [{ weightKg: 16, reps: 10, done: true }],
          },
        ],
        movementPattern: "hinge",
        equipment: "kettlebell",
        lighten: { family: "hinge", pct: 70 },
      }),
    ).toBe(16); // progression says 20, one bell lighter is 16
  });

  it("is null without history", () => {
    expect(
      startTargetKg({
        history: [],
        movementPattern: "squat",
        equipment: "barbell",
        lighten: null,
      }),
    ).toBeNull();
  });
});
