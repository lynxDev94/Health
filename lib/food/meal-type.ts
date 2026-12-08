import type { MealType } from "./constants";

/** A sensible default meal for the local hour (0–23). */
export function defaultMealType(localHour: number): MealType {
  if (localHour >= 4 && localHour < 11) return "breakfast";
  if (localHour >= 11 && localHour < 15) return "lunch";
  if (localHour >= 17 && localHour < 21) return "dinner";
  return "snack";
}

/** The current hour (0–23) in a time zone (UTC when the zone is invalid). */
export function hourInZone(timeZone: string, now: Date = new Date()): number {
  const format = (zone: string) =>
    Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: zone,
        hour: "2-digit",
        hourCycle: "h23",
      }).format(now),
    );
  try {
    return format(timeZone);
  } catch {
    return format("UTC");
  }
}
