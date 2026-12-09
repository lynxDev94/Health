import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";

/** How far back a finished session or a logged meal can be moved. */
export const EDIT_DAYS_BACK = 30;

/** The dates a session or meal can be moved to: today and the 30 days before. */
export function editWindow(today: IsoDate): { min: IsoDate; max: IsoDate } {
  return { min: addDays(today, -EDIT_DAYS_BACK), max: today };
}

export function isInEditWindow(date: IsoDate, today: IsoDate): boolean {
  const { min, max } = editWindow(today);
  return date >= min && date <= max;
}
