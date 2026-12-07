import { z } from "zod";

import { isoDateSchema, mondayDayNumber } from "@/lib/dates/iso-date";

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
