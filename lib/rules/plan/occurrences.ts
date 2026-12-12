import { addDays, isoWeekday } from "@/lib/dates/iso-date-math";
import { type IsoDate, isIsoDate } from "@/lib/dates/iso-date";

import type { Occurrence, PlanDayState, PlanItem } from "./types";

/** Longest range worked out at once (a month grid with its padding is 42 days). */
const MAX_RANGE_DAYS = 400;

/**
 * Every day of every item within [from, to], both inclusive. Repeats are expanded here,
 * never stored: daily, weekly on the chosen weekdays, monthly on the first day's day of
 * the month (the 31st falls on a shorter month's last day), up to repeat_until. A
 * skipped day (deleted, or replaced by a one-off copy) is left out; a done day is marked.
 * Sorted by day, then all-day items first, then by time.
 */
export function expandOccurrences(
  items: readonly PlanItem[],
  states: readonly PlanDayState[],
  from: IsoDate,
  to: IsoDate,
): Occurrence[] {
  if (!isIsoDate(from) || !isIsoDate(to)) throw new RangeError("Bad range.");
  if (to < from || addDays(from, MAX_RANGE_DAYS) < to)
    throw new RangeError("Range is empty or too long.");

  const stateOf = new Map(
    states.map((s) => [`${s.itemId}|${s.day}`, s.state] as const),
  );
  const result: Occurrence[] = [];
  for (const item of items) {
    for (const day of itemDays(item, from, to)) {
      const state = stateOf.get(`${item.id}|${day}`);
      if (state === "skipped") continue;
      result.push({ item, day, done: state === "done" });
    }
  }
  return result.sort(compareOccurrences);
}

/** The order on a day: all-day items first, then by start, end, when added, title. */
export function compareOccurrences(a: Occurrence, b: Occurrence): number {
  if (a.day !== b.day) return a.day < b.day ? -1 : 1;
  return compareItems(a.item, b.item);
}

function compareItems(a: PlanItem, b: PlanItem): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  const keys: [string, string][] = [
    [a.startTime ?? "", b.startTime ?? ""],
    [a.endTime ?? "", b.endTime ?? ""],
    [a.createdAt, b.createdAt],
    [a.title, b.title],
    [a.id, b.id],
  ];
  for (const [x, y] of keys) if (x !== y) return x < y ? -1 : 1;
  return 0;
}

/** The days of one item within [from, to]. */
export function itemDays(
  item: PlanItem,
  from: IsoDate,
  to: IsoDate,
): IsoDate[] {
  const first = item.date > from ? item.date : from;
  const until =
    item.repeatUntil !== null && item.repeatUntil < to ? item.repeatUntil : to;
  if (item.repeatKind === "none")
    return item.date >= from && item.date <= to ? [item.date] : [];
  if (first > until) return [];

  if (item.repeatKind === "monthly")
    return monthlyDays(item.date, first, until);

  const weekdays =
    item.repeatKind === "weekly" ? new Set(item.repeatWeekdays ?? []) : null;
  const days: IsoDate[] = [];
  for (let day = first; day <= until; day = addDays(day, 1)) {
    if (weekdays === null || weekdays.has(isoWeekday(day))) days.push(day);
  }
  return days;
}

function monthlyDays(start: IsoDate, from: IsoDate, to: IsoDate): IsoDate[] {
  const monthDay = Number(start.slice(8, 10));
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  const days: IsoDate[] = [];
  for (;;) {
    const day = monthDate(year, month, monthDay);
    if (day > to) return days;
    if (day >= from) days.push(day);
    month += 1;
    if (month === 13) {
      month = 1;
      year += 1;
    }
  }
}

/** Day N of a month, or its last day when the month is shorter (31 → 28 Feb). */
export function monthDate(
  year: number,
  month: number,
  monthDay: number,
): IsoDate {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(monthDay, lastDay);
  return `${year}-${pad(month)}-${pad(day)}`;
}

const pad = (n: number) => String(n).padStart(2, "0");
