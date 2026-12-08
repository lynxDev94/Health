import { assertInt, assertNumber, assertOneOf } from "../guards";
import { GOAL_DIRECTIONS, type GoalDirection, SEXES, type Sex } from "./types";

export const DEFAULT_DEFICIT_KCAL = 500;
export const MIN_DEFICIT_KCAL = 300;
export const MAX_DEFICIT_KCAL = 500;
export const SURPLUS_KCAL = 250;
/** Never below this, whatever the deficit and adjustments. */
export const MIN_KCAL: Record<Sex, number> = { male: 1500, female: 1200 };
export const MAX_ADJUSTMENT_KCAL = 600;

const STEP = 50;

/** The lowest calorie target allowed: the BMR or the sex minimum, whichever is higher. */
export function calorieFloor(bmr: number, sex: Sex): number {
  assertOneOf("sex", sex, SEXES);
  return Math.ceil(Math.max(bmr, MIN_KCAL[sex]) / STEP) * STEP;
}

/** Daily calorie target, rounded to 50 kcal. */
export function calorieTarget(input: {
  tdee: number;
  bmr: number;
  sex: Sex;
  direction: GoalDirection;
  deficitKcal: number;
  adjustmentKcal: number;
}): number {
  assertNumber("tdee", input.tdee, 800, 8000);
  assertOneOf("direction", input.direction, GOAL_DIRECTIONS);
  assertInt(
    "deficitKcal",
    input.deficitKcal,
    MIN_DEFICIT_KCAL,
    MAX_DEFICIT_KCAL,
  );
  assertInt(
    "adjustmentKcal",
    input.adjustmentKcal,
    -MAX_ADJUSTMENT_KCAL,
    MAX_ADJUSTMENT_KCAL,
  );
  const base =
    input.direction === "lose"
      ? input.tdee - input.deficitKcal
      : input.direction === "gain"
        ? input.tdee + SURPLUS_KCAL
        : input.tdee;
  const rounded = Math.round((base + input.adjustmentKcal) / STEP) * STEP;
  return Math.max(rounded, calorieFloor(input.bmr, input.sex));
}
