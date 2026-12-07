import { type IsoDate, isoWeekNumber, toDayNumber } from "@/lib/dates/iso-date";

const numberFormat = new Intl.NumberFormat("en-US");

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** "MON 07 DEC" for the Today header. */
export function formatDayLabel(date: IsoDate): string {
  const instant = new Date(toDayNumber(date) * 86_400_000);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(
      instant,
    );
  return `${part({ weekday: "short" })} ${part({ day: "2-digit" })} ${part({ month: "short" })}`.toUpperCase();
}

export function formatWeekLabel(date: IsoDate): string {
  return `Week ${isoWeekNumber(date)}`;
}
