import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";

export const SCHEDULE_DATE_ERROR = "Pick a future date to schedule";

/** A Scheduled task needs a show-from day after today; otherwise it would just be Next. */
export function isScheduleDate(
  date: string | null,
  today: IsoDate,
): date is IsoDate {
  return date !== null && date !== "" && date > today;
}

/** The day the picker opens on when Scheduled is chosen: the task's own later day, or tomorrow. */
export function scheduleDefault(date: string | null, today: IsoDate): IsoDate {
  return isScheduleDate(date, today) ? date : addDays(today, 1);
}
