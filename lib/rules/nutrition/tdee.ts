import { assertInt, assertNumber, assertOneOf } from "../guards";
import { ACTIVITY_LEVELS, type ActivityLevel } from "./types";

/** Multiplier for daily life outside training. */
export const ACTIVITY_BASE: Record<ActivityLevel, number> = {
  desk: 1.2,
  on_feet: 1.35,
  physical: 1.5,
};

/** Added per training day a week (owner decision: desk + 5 days = 1.45). */
export const TRAINING_DAY_BUMP = 0.05;
export const MAX_COUNTED_TRAINING_DAYS = 6;

export function activityFactor(
  level: ActivityLevel,
  trainingDays: number,
): number {
  assertOneOf("activityLevel", level, ACTIVITY_LEVELS);
  assertInt("trainingDays", trainingDays, 0, 7);
  const days = Math.min(trainingDays, MAX_COUNTED_TRAINING_DAYS);
  // Rounded so 1.2 + 5 × 0.05 is exactly 1.45, not 1.4500000000000002.
  return (
    Math.round((ACTIVITY_BASE[level] + days * TRAINING_DAY_BUMP) * 1000) / 1000
  );
}

/** Total daily energy expenditure (kcal/day). */
export function tdee(bmr: number, factor: number): number {
  assertNumber("bmr", bmr, 500, 5000);
  assertNumber("factor", factor, 1, 2.5);
  return bmr * factor;
}
