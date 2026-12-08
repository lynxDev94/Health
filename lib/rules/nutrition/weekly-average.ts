import type { IsoDate } from "@/lib/dates/iso-date";

export type DayIntake = {
  date: IsoDate;
  kcal: number;
  protein: number;
  mealCount: number;
  /** the user marked the day as not fully logged */
  notFullyLogged: boolean;
};

export type IntakeAverage = {
  kcal: number | null;
  protein: number | null;
  daysCounted: number;
};

/** A day counts when it has at least one meal and isn't marked "not fully logged". */
export function countsTowardAverage(day: DayIntake): boolean {
  return day.mealCount > 0 && !day.notFullyLogged;
}

/** Average kcal and protein per counted day (whole numbers); null when no day counts. */
export function averageIntake(days: readonly DayIntake[]): IntakeAverage {
  const counted = days.filter(countsTowardAverage);
  if (counted.length === 0)
    return { kcal: null, protein: null, daysCounted: 0 };
  const sum = (pick: (day: DayIntake) => number) =>
    counted.reduce((total, day) => total + pick(day), 0);
  return {
    kcal: Math.round(sum((d) => d.kcal) / counted.length),
    protein: Math.round(sum((d) => d.protein) / counted.length),
    daysCounted: counted.length,
  };
}
