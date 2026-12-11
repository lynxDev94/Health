import { addDays, isoWeekday } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";

import { monthDate } from "./occurrences";
import type { Occurrence, PlanColor } from "./types";

/** A month as "YYYY-MM". */
export type IsoMonth = string;

const ISO_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isIsoMonth(value: string): boolean {
  const match = ISO_MONTH.exec(value);
  return match !== null && Number(match[1]) >= 2000 && Number(match[1]) <= 2100;
}

export function monthOf(day: IsoDate): IsoMonth {
  return day.slice(0, 7);
}

export function addMonths(month: IsoMonth, count: number): IsoMonth {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
  const next = index + count;
  return `${Math.floor(next / 12)}-${String((next % 12) + 1).padStart(2, "0")}`;
}

/** First and last day of a month. */
export function monthRange(month: IsoMonth): { from: IsoDate; to: IsoDate } {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return { from: `${month}-01`, to: monthDate(year, m, 31) };
}

/** Most dots under a day's number (one per item after the first). */
export const MAX_DOTS = 3;

export type MonthCell = {
  date: IsoDate;
  dayOfMonth: number;
  count: number;
  /** the first item's colour (by the day's order), null without items */
  color: PlanColor | null;
  /** one per item after the first, at most MAX_DOTS */
  dots: number;
  past: boolean;
  today: boolean;
};

/** A week row: Monday first; null for days outside the month. */
export type MonthWeek = (MonthCell | null)[];

/**
 * The month as weeks starting on Monday (4–6 rows). A day with items gets its first
 * item's colour and a dot for each further item; days before today are marked past.
 * `occurrences` must be sorted (expandOccurrences does that).
 */
export function monthGrid(
  month: IsoMonth,
  occurrences: readonly Occurrence[],
  today: IsoDate,
): MonthWeek[] {
  if (!isIsoMonth(month)) throw new RangeError(`Not a month: ${month}`);
  const { from, to } = monthRange(month);
  const byDay = new Map<IsoDate, Occurrence[]>();
  for (const occurrence of occurrences) {
    if (occurrence.day < from || occurrence.day > to) continue;
    const list = byDay.get(occurrence.day) ?? [];
    list.push(occurrence);
    byDay.set(occurrence.day, list);
  }

  const weeks: MonthWeek[] = [];
  let week: MonthWeek = Array.from(
    { length: isoWeekday(from) - 1 },
    () => null,
  );
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const list = byDay.get(day) ?? [];
    week.push({
      date: day,
      dayOfMonth: Number(day.slice(8, 10)),
      count: list.length,
      color: list[0]?.item.color ?? null,
      dots: Math.min(Math.max(list.length - 1, 0), MAX_DOTS),
      past: day < today,
      today: day === today,
    });
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }
  return weeks;
}
