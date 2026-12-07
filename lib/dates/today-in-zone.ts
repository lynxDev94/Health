import type { IsoDate } from "./iso-date";

/**
 * The user's local calendar date for an instant, in an IANA time zone.
 * Falls back to UTC if the zone is unknown, so a bad profile value cannot crash a page.
 */
export function todayInZone(timeZone: string, now: Date = new Date()): IsoDate {
  return formatInZone(now, timeZone) ?? now.toISOString().slice(0, 10);
}

function formatInZone(now: Date, timeZone: string): IsoDate | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value;
    const [year, month, day] = [part("year"), part("month"), part("day")];
    return year && month && day ? `${year}-${month}-${day}` : null;
  } catch {
    return null;
  }
}
