import { type IsoDate } from "@/lib/dates/iso-date";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { addDays } from "@/lib/dates/iso-date-math";

import { BACKLOG_DAYS } from "./constants";

/** The earliest date a meal can be logged for. */
export function earliestLogDate(today: IsoDate): IsoDate {
  return addDays(today, -BACKLOG_DAYS);
}

export function isLoggableDate(date: IsoDate, today: IsoDate): boolean {
  return (
    isoDateSchema.safeParse(date).success &&
    date <= today &&
    date >= earliestLogDate(today)
  );
}

/** A `?date=` search param as a loggable date, falling back to today. */
export function resolveLogDate(param: unknown, today: IsoDate): IsoDate {
  return typeof param === "string" && isLoggableDate(param, today)
    ? param
    : today;
}

/** A `?date=` param for viewing a day: any valid past date, else today. */
export function resolveViewDate(param: unknown, today: IsoDate): IsoDate {
  return typeof param === "string" &&
    isoDateSchema.safeParse(param).success &&
    param <= today
    ? param
    : today;
}
