import { z } from "zod";

import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { addDays, daysBetween } from "@/lib/dates/iso-date-math";

const inputSchema = z.object({
  startDate: isoDateSchema,
  slipDates: z.array(isoDateSchema),
  today: isoDateSchema,
});

export type AvoidStreakInput = z.input<typeof inputSchema>;

/**
 * Clean days for an "avoid" habit: days since the last slip (or since the start),
 * counting today. A slip today means 0. Slips after today are ignored.
 */
export function avoidStreak(input: AvoidStreakInput): number {
  const { startDate, slipDates, today } = inputSchema.parse(input);
  if (today < startDate) return 0;

  const lastSlip = slipDates
    .filter((date) => date <= today && date >= startDate)
    .reduce<string | null>(
      (latest, date) => (!latest || date > latest ? date : latest),
      null,
    );

  if (lastSlip === today) return 0;
  const cleanFrom = lastSlip ? addDays(lastSlip, 1) : startDate;
  return daysBetween(cleanFrom, today) + 1;
}

/** Longest run of clean days for an "avoid" habit, from its start to today. */
export function bestAvoidStreak(input: AvoidStreakInput): number {
  const { startDate, slipDates, today } = inputSchema.parse(input);
  if (today < startDate) return 0;

  const slips = [...new Set(slipDates)]
    .filter((date) => date >= startDate && date <= today)
    .sort();
  let best = 0;
  let cleanFrom = startDate;
  for (const slip of slips) {
    best = Math.max(best, daysBetween(cleanFrom, slip));
    cleanFrom = addDays(slip, 1);
  }
  return Math.max(best, avoidStreak({ startDate, slipDates, today }));
}
