import { assertNumber, assertOneOf } from "../guards";
import { GOAL_DIRECTIONS, type GoalDirection } from "./types";

/** g per kg: in the 1.8–2.2 range in a deficit, 1.6–1.8 at maintenance. */
export const PROTEIN_G_PER_KG: Record<GoalDirection, number> = {
  lose: 1.9,
  maintain: 1.7,
  gain: 1.8,
};

/** Losing with the current weight more than 10 % above the goal: use the goal weight. */
export const FAR_ABOVE_GOAL_RATIO = 1.1;

export function proteinReferenceWeight(
  direction: GoalDirection,
  currentKg: number,
  goalKg: number,
): number {
  return direction === "lose" && currentKg > goalKg * FAR_ABOVE_GOAL_RATIO
    ? goalKg
    : currentKg;
}

/** Daily protein target in grams, rounded to 5 g. */
export function proteinTarget(input: {
  direction: GoalDirection;
  currentKg: number;
  goalKg: number;
}): number {
  assertOneOf("direction", input.direction, GOAL_DIRECTIONS);
  assertNumber("currentKg", input.currentKg, 30, 300);
  assertNumber("goalKg", input.goalKg, 30, 300);
  const reference = proteinReferenceWeight(
    input.direction,
    input.currentKg,
    input.goalKg,
  );
  return Math.round((PROTEIN_G_PER_KG[input.direction] * reference) / 5) * 5;
}
