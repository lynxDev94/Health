import type { IsoDate } from "@/lib/dates/iso-date";
import { daysBetween } from "@/lib/dates/iso-date-math";

/**
 * Where the weight would be on `date` at the target pace from the start, never past
 * the goal. `paceKgPerWeek` is negative for loss.
 */
export function targetWeightOn(input: {
  start: { date: IsoDate; weightKg: number };
  paceKgPerWeek: number;
  goalKg: number;
  date: IsoDate;
}): number {
  const weeks = daysBetween(input.start.date, input.date) / 7;
  const projected = input.start.weightKg + input.paceKgPerWeek * weeks;
  const bounded =
    input.paceKgPerWeek < 0
      ? Math.max(projected, input.goalKg)
      : input.paceKgPerWeek > 0
        ? Math.min(projected, input.goalKg)
        : projected;
  return Math.round(bounded * 10) / 10;
}
