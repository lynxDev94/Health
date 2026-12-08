import type { IsoDate } from "@/lib/dates/iso-date";

import { ageFromBirthYear, mifflinStJeor } from "./bmr";
import { calorieFloor, calorieTarget } from "./calorie-target";
import { proteinTarget } from "./protein-target";
import { activityFactor, tdee as totalExpenditure } from "./tdee";
import type { ActivityLevel, GoalDirection, Sex } from "./types";

/** kcal in a kilogram of body fat (the usual estimate). */
export const KCAL_PER_KG = 7700;

export type TargetProfile = {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  activityLevel: ActivityLevel;
  trainingDays: number;
  goalDirection: GoalDirection;
  goalWeightKg: number;
  deficitKcal: number;
  adjustmentKcal: number;
};

export type DailyTargets = {
  kcal: number;
  proteinG: number;
  bmr: number;
  tdee: number;
  floorKcal: number;
  /** expected weight change per week from the energy balance (negative = loss) */
  paceKgPerWeek: number;
};

export function dailyTargets(
  profile: TargetProfile,
  weightKg: number,
  today: IsoDate,
): DailyTargets {
  const bmr = mifflinStJeor({
    sex: profile.sex,
    weightKg,
    heightCm: profile.heightCm,
    age: ageFromBirthYear(profile.birthYear, today),
  });
  const tdee = totalExpenditure(
    bmr,
    activityFactor(profile.activityLevel, profile.trainingDays),
  );
  const kcal = calorieTarget({
    tdee,
    bmr,
    sex: profile.sex,
    direction: profile.goalDirection,
    deficitKcal: profile.deficitKcal,
    adjustmentKcal: profile.adjustmentKcal,
  });
  return {
    kcal,
    proteinG: proteinTarget({
      direction: profile.goalDirection,
      currentKg: weightKg,
      goalKg: profile.goalWeightKg,
    }),
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    floorKcal: calorieFloor(bmr, profile.sex),
    paceKgPerWeek:
      profile.goalDirection === "maintain"
        ? 0
        : Math.round(((kcal - tdee) * 7 * 100) / KCAL_PER_KG) / 100,
  };
}
