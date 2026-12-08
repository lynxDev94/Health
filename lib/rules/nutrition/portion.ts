// No Zod: the meal editor runs this in the browser on every stepper tap.
import { assertNumber } from "../guards";
import type { Macros } from "./types";

export const MAX_GRAMS = 5000;

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Values for `grams` of a food, from its per-100 g values (rounded to 0.1). */
export function scalePer100(per100: Macros, grams: number): Macros {
  assertNumber("grams", grams, 0, MAX_GRAMS);
  const factor = grams / 100;
  return {
    kcal: round1(per100.kcal * factor),
    protein: round1(per100.protein * factor),
    carbs: round1(per100.carbs * factor),
    fat: round1(per100.fat * factor),
  };
}

/** Per-100 g values from what a portion of `grams` contains (manual entry). */
export function per100FromPortion(portion: Macros, grams: number): Macros {
  assertNumber("grams", grams, 0.1, MAX_GRAMS);
  const factor = 100 / grams;
  return {
    kcal: round1(portion.kcal * factor),
    protein: round1(portion.protein * factor),
    carbs: round1(portion.carbs * factor),
    fat: round1(portion.fat * factor),
  };
}
