import { z } from "zod";

import { mondayDayNumber } from "@/lib/dates/iso-date";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";

const inputSchema = z.object({
  completedDates: z.array(isoDateSchema),
  targetPerWeek: z.number().int().min(1).max(7),
  today: isoDateSchema,
});

export type WeeklyStreakInput = z.input<typeof inputSchema>;

/**
 * Number of consecutive ISO weeks (Mon–Sun) in which a habit was done at least
 * `targetPerWeek` times on distinct days, counting back from the current week.
 *
 * The current week counts once the target is met; while it is still in progress
 * and not yet met, it does not break the streak. Dates after `today` are ignored.
 */
export function weeklyStreak(input: WeeklyStreakInput): number {
  const { completedDates, targetPerWeek, today } = inputSchema.parse(input);

  const daysPerWeek = countDistinctDaysPerWeek(completedDates, today);
  const isMet = (weekMonday: number) =>
    (daysPerWeek.get(weekMonday) ?? 0) >= targetPerWeek;

  const currentWeek = mondayDayNumber(today);
  let streak = isMet(currentWeek) ? 1 : 0;
  for (let week = currentWeek - 7; isMet(week); week -= 7) streak += 1;
  return streak;
}

function countDistinctDaysPerWeek(
  dates: string[],
  today: string,
): Map<number, number> {
  const counts = new Map<number, number>();
  for (const date of new Set(dates)) {
    if (date > today) continue;
    const week = mondayDayNumber(date);
    counts.set(week, (counts.get(week) ?? 0) + 1);
  }
  return counts;
}

/**
 * Longest run of consecutive ISO weeks that met the target, up to the current week
 * (which counts only once met).
 */
export function bestWeeklyStreak(input: WeeklyStreakInput): number {
  const { completedDates, targetPerWeek, today } = inputSchema.parse(input);
  const metWeeks = [
    ...countDistinctDaysPerWeek(completedDates, today).entries(),
  ]
    .filter(([, count]) => count >= targetPerWeek)
    .map(([week]) => week)
    .sort((a, b) => a - b);

  let best = 0;
  let run = 0;
  let previous: number | null = null;
  for (const week of metWeeks) {
    run = previous !== null && week - previous === 7 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = week;
  }
  return best;
}
