import { z } from "zod";

import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { addDays, isoWeekday } from "@/lib/dates/iso-date-math";

const inputSchema = z.object({
  doneDates: z.array(isoDateSchema),
  today: isoDateSchema,
  startDate: isoDateSchema,
  /** Scheduled ISO weekdays (1–7); omit for every day. */
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).optional(),
});

export type DailyStreakInput = z.input<typeof inputSchema>;

const MAX_DAYS = 3660;

/**
 * Consecutive scheduled days done, counting back from today.
 * Today not done yet does not break the streak; unscheduled days are skipped.
 */
export function dailyStreak(input: DailyStreakInput): number {
  const { doneDates, today, startDate, weekdays } = inputSchema.parse(input);
  const done = new Set(doneDates);
  const isScheduled = (date: string) =>
    !weekdays || weekdays.includes(isoWeekday(date));

  let streak = 0;
  let date = today;
  for (let i = 0; i < MAX_DAYS && date >= startDate; i += 1) {
    if (isScheduled(date)) {
      if (done.has(date)) streak += 1;
      else if (date !== today) break;
    }
    date = addDays(date, -1);
  }
  return streak;
}

/** Longest run of consecutive scheduled days done, from startDate to today. */
export function bestDailyStreak(input: DailyStreakInput): number {
  const { doneDates, today, startDate, weekdays } = inputSchema.parse(input);
  const done = new Set(doneDates);
  const isScheduled = (date: string) =>
    !weekdays || weekdays.includes(isoWeekday(date));

  let best = 0;
  let run = 0;
  let date =
    startDate < addDays(today, -MAX_DAYS)
      ? addDays(today, -MAX_DAYS)
      : startDate;
  for (; date <= today; date = addDays(date, 1)) {
    if (!isScheduled(date)) continue;
    if (done.has(date)) {
      run += 1;
      best = Math.max(best, run);
    } else if (date !== today) {
      run = 0;
    }
  }
  return best;
}
