// No imports on purpose: client components use these constants.

export const SEXES = ["male", "female"] as const;
export type Sex = (typeof SEXES)[number];

/** Daily activity outside training. */
export const ACTIVITY_LEVELS = ["desk", "on_feet", "physical"] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];

export const GOAL_DIRECTIONS = ["lose", "maintain", "gain"] as const;
export type GoalDirection = (typeof GOAL_DIRECTIONS)[number];

/** kcal and grams of protein, carbs and fat (per 100 g, per portion or per day). */
export type Macros = {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
};
