import type { MealType } from "./constants";

/**
 * The meal to preselect for the local hour (0–23): from the start of the user's day
 * until 11:00 Breakfast, 11–16 Lunch, 16–21 Dinner, otherwise Snack. Hours before the
 * day starts (after midnight, with a later day start) still belong to yesterday: Snack.
 */
export function defaultMealType(
  localHour: number,
  dayStartHour: number,
): MealType {
  if (localHour < dayStartHour) return "snack";
  if (localHour < 11) return "breakfast";
  if (localHour < 16) return "lunch";
  if (localHour < 21) return "dinner";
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
