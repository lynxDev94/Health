import { describe, expect, it } from "vitest";

import { type PatternInput, movementPattern } from "./movement-pattern";

const ex = (
  name: string,
  bodyPart: string,
  target: string,
  equipment = "barbell",
): PatternInput => ({ name, bodyPart, target, equipment });

describe("movementPattern", () => {
  it.each([
    [ex("barbell bench press", "chest", "pectorals"), "push_horizontal"],
    [ex("push-up", "chest", "pectorals", "body weight"), "push_horizontal"],
    [
      ex("dumbbell standing overhead press", "shoulders", "delts"),
      "push_vertical",
    ],
    [ex("chest dip", "chest", "pectorals", "body weight"), "push_vertical"],
    [ex("barbell bent over row", "back", "upper back"), "pull_horizontal"],
    [ex("pull-up", "back", "lats", "body weight"), "pull_vertical"],
    [ex("cable pulldown", "back", "lats", "cable"), "pull_vertical"],
    [ex("barbell full squat", "upper legs", "glutes"), "squat"],
    [
      ex("kettlebell goblet squat", "upper legs", "quads", "kettlebell"),
      "squat",
    ],
    [ex("barbell deadlift", "upper legs", "glutes"), "hinge"],
    [ex("barbell romanian deadlift", "upper legs", "hamstrings"), "hinge"],
    [ex("kettlebell swing", "upper legs", "glutes", "kettlebell"), "hinge"],
    [ex("dumbbell lunge", "upper legs", "glutes", "dumbbell"), "lunge"],
    [ex("farmers walk", "upper legs", "quads", "dumbbell"), "carry"],
    [ex("3/4 sit-up", "waist", "abs", "body weight"), "core"],
    [
      ex("burpee", "cardio", "cardiovascular system", "body weight"),
      "conditioning",
    ],
    [
      ex("side neck stretch", "neck", "levator scapulae", "body weight"),
      "mobility",
    ],
  ] as const)("%o → %s", (input, expected) => {
    expect(movementPattern(input)).toBe(expected);
  });

  it("returns null for isolation work without a main pattern", () => {
    expect(
      movementPattern(ex("barbell curl", "upper arms", "biceps")),
    ).toBeNull();
    expect(
      movementPattern(ex("standing calf raise", "lower legs", "calves")),
    ).toBeNull();
  });
});
