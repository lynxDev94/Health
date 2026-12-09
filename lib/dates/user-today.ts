import type { IsoDate } from "./iso-date";
import { dayOf } from "@/lib/rules/dates/day-boundary";

/** What "today" means for a user: their time zone and the hour their day starts. */
export function userToday(
  user: { timezone: string; dayStartHour: number },
  now: Date = new Date(),
): IsoDate {
  return dayOf(now, user.timezone, user.dayStartHour);
}
