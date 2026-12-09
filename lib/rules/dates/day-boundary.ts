import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";

import { assertInt } from "../guards";

/** Before this local hour, an instant still belongs to the previous day (late nights). */
export const DEFAULT_DAY_START_HOUR = 4;
export const MAX_DAY_START_HOUR = 6;

/**
 * The day an instant counts for: its local date in `timeZone`, or the date before
 * when the local clock reads earlier than `dayStartHour`:00. The local wall-clock hour
 * is compared (not "now minus n hours"), so DST changes can't shift the boundary.
 * An unknown zone falls back to UTC, so a bad profile value cannot crash a page.
 */
export function dayOf(
  instant: Date,
  timeZone: string,
  dayStartHour: number,
): IsoDate {
  assertInt("dayStartHour", dayStartHour, 0, MAX_DAY_START_HOUR);
  const local = localParts(instant, timeZone) ?? utcParts(instant);
  return local.hour < dayStartHour ? addDays(local.date, -1) : local.date;
}

type LocalParts = { date: IsoDate; hour: number };

function localParts(instant: Date, timeZone: string): LocalParts | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(instant);
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value;
    const [year, month, day, hour] = [
      part("year"),
      part("month"),
      part("day"),
      part("hour"),
    ];
    if (!year || !month || !day || !hour) return null;
    return { date: `${year}-${month}-${day}`, hour: Number(hour) };
  } catch {
    return null;
  }
}

function utcParts(instant: Date): LocalParts {
  return {
    date: instant.toISOString().slice(0, 10),
    hour: instant.getUTCHours(),
  };
}
