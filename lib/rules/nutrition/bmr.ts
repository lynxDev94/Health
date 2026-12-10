import type { IsoDate } from "@/lib/dates/iso-date";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";

import { assertInt, assertNumber, assertOneOf } from "../guards";
import { SEXES, type Sex } from "./types";

/** Age in whole years from the birth year (the year of `today` minus it). */
export function ageFromBirthYear(birthYear: number, today: IsoDate): number {
  const year = Number(isoDateSchema.parse(today).slice(0, 4));
  assertInt("birthYear", birthYear, 1900, year);
  return year - birthYear;
}

/** Basal metabolic rate (kcal/day), Mifflin-St Jeor. */
export function mifflinStJeor(input: {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
}): number {
  assertOneOf("sex", input.sex, SEXES);
  assertNumber("weightKg", input.weightKg, 30, 300);
  assertNumber("heightCm", input.heightCm, 100, 250);
  assertInt("age", input.age, 10, 120);
  const base = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age;
  return input.sex === "male" ? base + 5 : base - 161;
}
