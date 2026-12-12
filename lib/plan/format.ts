import { isoWeekday } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { PlanItem } from "@/lib/rules/plan/types";

const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAYS_LONG = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function weekdayShort(isoWeekdayNumber: number): string {
  return WEEKDAYS_SHORT[isoWeekdayNumber - 1] ?? "";
}

export function weekdayLong(isoWeekdayNumber: number): string {
  return WEEKDAYS_LONG[isoWeekdayNumber - 1] ?? "";
}

const dayOfMonth = (date: IsoDate) => Number(date.slice(8, 10));
const monthName = (date: IsoDate) => MONTHS[Number(date.slice(5, 7)) - 1] ?? "";

/** "SAT 12 DEC" */
export function formatTodayLabel(date: IsoDate): string {
  return `${weekdayShort(isoWeekday(date))} ${dayOfMonth(date)} ${monthName(date).slice(0, 3)}`.toUpperCase();
}

/** "Tue 15 Dec" */
export function formatShortDay(date: IsoDate): string {
  return `${weekdayShort(isoWeekday(date))} ${dayOfMonth(date)} ${monthName(date).slice(0, 3)}`;
}

/** "Mon 14" */
export function formatWeekdayDay(date: IsoDate): string {
  return `${weekdayShort(isoWeekday(date))} ${dayOfMonth(date)}`;
}

/** "SATURDAY 12" (Day view title) */
export function formatDayTitle(date: IsoDate): string {
  return `${WEEKDAYS_LONG[isoWeekday(date) - 1] ?? ""} ${dayOfMonth(date)}`.toUpperCase();
}

/** "DECEMBER 2026" */
export function formatMonthTitle(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1] ?? ""} ${month.slice(0, 4)}`.toUpperCase();
}

/** "12 December" (a day's accessible name in the month grid) */
export function formatDayName(date: IsoDate): string {
  return `${dayOfMonth(date)} ${monthName(date)}`;
}

/** "December" */
export function formatMonthName(date: IsoDate): string {
  return monthName(date);
}

/** "10:00–11:00", or "All day" */
export function formatItemTime(
  item: Pick<PlanItem, "allDay" | "startTime" | "endTime">,
): string {
  if (item.allDay || item.startTime === null) return "All day";
  return item.endTime ? `${item.startTime}–${item.endTime}` : item.startTime;
}

/** UPCOMING's line: "Mon 14 · 09:00" or "Wed 16 · All day". */
export function formatUpcomingWhen(
  item: Pick<PlanItem, "allDay" | "startTime">,
  day: IsoDate,
): string {
  return `${formatWeekdayDay(day)} · ${item.allDay || item.startTime === null ? "All day" : item.startTime}`;
}

/** "1 item", "3 items" */
export function itemCount(count: number): string {
  return `${count} ${count === 1 ? "item" : "items"}`;
}

/** The repeat chip's label: "Weekly · Tue, Sat". */
export function repeatLabel(
  kind: PlanItem["repeatKind"],
  weekdays: readonly number[] | null,
): string {
  if (kind === "daily") return "Daily";
  if (kind === "monthly") return "Monthly";
  if (kind === "weekly") {
    const days = [...(weekdays ?? [])].sort((a, b) => a - b);
    return days.length === 0
      ? "Weekly"
      : `Weekly · ${days.map(weekdayShort).join(", ")}`;
  }
  return "Never";
}
