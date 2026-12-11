import type { IsoDate } from "@/lib/dates/iso-date";

const MS_PER_DAY = 86_400_000;

function utcInstant(date: IsoDate): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`));
}

function dayDiff(from: IsoDate, to: IsoDate): number {
  return Math.round(
    (utcInstant(to).getTime() - utcInstant(from).getTime()) / MS_PER_DAY,
  );
}

const shortDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});
const weekdayDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** "5 Dec" */
export function formatShortDate(date: IsoDate): string {
  return shortDate.format(utcInstant(date));
}

/** History's day headings: "TODAY", "YESTERDAY", "TUE 9 DEC". */
export function dayHeading(date: IsoDate, today: IsoDate): string {
  const diff = dayDiff(date, today);
  if (diff === 0) return "TODAY";
  if (diff === 1) return "YESTERDAY";
  return weekdayDate.format(utcInstant(date)).replace(",", "").toUpperCase();
}

/** The When chip's label for a picked day: "Today", "Yesterday", "Tue 9 Dec". */
export function whenLabel(date: IsoDate, today: IsoDate): string {
  const diff = dayDiff(date, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return weekdayDate.format(utcInstant(date)).replace(",", "");
}

const monthShort = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "short",
});
const monthLong = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
});

/** "Sep" (chart labels). */
export function formatMonth(date: IsoDate): string {
  return monthShort.format(utcInstant(date));
}

/** "September" (sentences: "up €51 since September"). */
export function formatMonthLong(date: IsoDate): string {
  return monthLong.format(utcInstant(date));
}
