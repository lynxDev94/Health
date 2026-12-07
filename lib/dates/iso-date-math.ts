import {
  fromDayNumber,
  type IsoDate,
  toDayNumber,
  weekdayIndex,
} from "./iso-date";

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromDayNumber(toDayNumber(date) + days);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return toDayNumber(to) - toDayNumber(from);
}

/** ISO weekday 1 (Mon) … 7 (Sun). */
export function isoWeekday(date: IsoDate): number {
  return weekdayIndex(date) + 1;
}

/** Monday of the ISO week containing `date`. */
export function startOfIsoWeek(date: IsoDate): IsoDate {
  return addDays(date, -weekdayIndex(date));
}
