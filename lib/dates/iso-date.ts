/** A calendar date as "YYYY-MM-DD", with no time or time zone attached. */
export type IsoDate = string;

const MS_PER_DAY = 86_400_000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date as "YYYY-MM-DD" (no zod: this file runs in client bundles too). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value
  );
}

/** Days since 1970-01-01 for a calendar date (UTC, so no DST surprises). */
export function toDayNumber(date: IsoDate): number {
  if (!isIsoDate(date)) throw new Error(`Not a calendar date: ${date}`);
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / MS_PER_DAY);
}

export function fromDayNumber(day: number): IsoDate {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(date: IsoDate): number {
  // 1970-01-01 was a Thursday (index 3).
  return (((toDayNumber(date) + 3) % 7) + 7) % 7;
}

/** Monday of the ISO week containing `date`, as a day number. */
export function mondayDayNumber(date: IsoDate): number {
  return toDayNumber(date) - weekdayIndex(date);
}

/** ISO-8601 week number (1–53). */
export function isoWeekNumber(date: IsoDate): number {
  const thursday = mondayDayNumber(date) + 3;
  const year = new Date(thursday * MS_PER_DAY).getUTCFullYear();
  const firstThursdayWeekMonday = mondayDayNumber(`${year}-01-04`);
  return Math.floor((thursday - 3 - firstThursdayWeekMonday) / 7) + 1;
}
