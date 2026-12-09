import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";

import { countsTowardAverage, type DayIntake } from "./weekly-average";

export const TREND_RANGES = ["week", "30", "90"] as const;
export type TrendRange = (typeof TREND_RANGES)[number];

/** Within this share of the kcal target counts as "on target" (±10 %). */
export const KCAL_ON_TARGET_SHARE = 0.1;

/**
 * The days a range covers: "week" is this Monday to Sunday (days after today stay
 * empty), "30" and "90" end today.
 */
export function trendRangeDates(
  range: TrendRange,
  today: IsoDate,
): { from: IsoDate; to: IsoDate } {
  if (range === "week") {
    const from = startOfIsoWeek(today);
    return { from, to: addDays(from, 6) };
  }
  return { from: addDays(today, -(Number(range) - 1)), to: today };
}

export type NutritionTargets = { kcal: number; proteinG: number };

export function hitsProteinTarget(
  day: Pick<DayIntake, "protein">,
  targets: NutritionTargets,
): boolean {
  return day.protein >= targets.proteinG;
}

export function isKcalOnTarget(
  day: Pick<DayIntake, "kcal">,
  targets: NutritionTargets,
): boolean {
  return (
    Math.abs(day.kcal - targets.kcal) <= targets.kcal * KCAL_ON_TARGET_SHARE
  );
}

export type IntakeSummary = {
  /** Whole numbers over complete days; null when no day is complete. */
  averageKcal: number | null;
  averageProtein: number | null;
  /** Days with meals and not marked "not fully logged", up to today. */
  completeDays: number;
  /** Days of the range up to today. */
  daysSoFar: number;
  /** Complete days that reached the protein target (null without targets). */
  proteinHitDays: number | null;
  /** Complete days within ±10 % of the kcal target (null without targets). */
  kcalOnTargetDays: number | null;
};

/** Averages and target counts for a range; days after today and incomplete days don't count. */
export function summarizeIntake(
  days: readonly DayIntake[],
  targets: NutritionTargets | null,
  today: IsoDate,
): IntakeSummary {
  const soFar = days.filter((day) => day.date <= today);
  const complete = soFar.filter(countsTowardAverage);
  const average = (pick: (day: DayIntake) => number) =>
    complete.length === 0
      ? null
      : Math.round(
          complete.reduce((sum, day) => sum + pick(day), 0) / complete.length,
        );
  const count = (
    test: (day: DayIntake, targets: NutritionTargets) => boolean,
  ) => (targets ? complete.filter((day) => test(day, targets)).length : null);
  return {
    averageKcal: average((day) => day.kcal),
    averageProtein: average((day) => day.protein),
    completeDays: complete.length,
    daysSoFar: soFar.length,
    proteinHitDays: count(hitsProteinTarget),
    kcalOnTargetDays: count(isKcalOnTarget),
  };
}

export type TrendDayState = "complete" | "incomplete" | "empty" | "future";

/**
 * How a day is drawn: complete days count; incomplete ones (marked "not fully logged")
 * are greyed; empty days have no meals; future days are after today.
 */
export function trendDayState(day: DayIntake, today: IsoDate): TrendDayState {
  if (day.date > today) return "future";
  if (day.mealCount === 0) return "empty";
  return countsTowardAverage(day) ? "complete" : "incomplete";
}

export type FoodItemEntry = {
  date: IsoDate;
  name: string;
  kcal: number;
  protein: number;
};

export type TopFood = {
  name: string;
  kcal: number;
  protein: number;
  /** How many times it was logged in the range. */
  times: number;
};

/** "Greek  Yoghurt " and "greek yoghurt" are the same food. */
export function foodKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
}

/**
 * Foods that gave the most kcal or protein in the range, summed over every logging,
 * whole numbers. Named as first logged; ties keep the first-logged order.
 */
export function topFoods(
  items: readonly FoodItemEntry[],
  by: "kcal" | "protein",
  limit = 5,
): TopFood[] {
  const foods = new Map<string, TopFood>();
  for (const item of items) {
    const key = foodKey(item.name);
    const food = foods.get(key) ?? {
      name: item.name.trim().replace(/\s+/g, " "),
      kcal: 0,
      protein: 0,
      times: 0,
    };
    food.kcal += item.kcal;
    food.protein += item.protein;
    food.times += 1;
    foods.set(key, food);
  }
  return [...foods.values()]
    .filter((food) => food[by] > 0)
    .sort((a, b) => b[by] - a[by])
    .slice(0, limit)
    .map((food) => ({
      ...food,
      kcal: Math.round(food.kcal),
      protein: Math.round(food.protein),
    }));
}
