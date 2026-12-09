/**
 * One habit on one day. done: did it (avoid: a clean day). missed: scheduled, not done
 * and over. slip: an avoid habit slipped. open: today, not done yet (or a per-week
 * habit's day without it: never "missed"). off: not scheduled or before the start.
 * No imports, so client components can use it without the date helpers' Zod.
 */
export type HabitDayState =
  "done" | "missed" | "slip" | "open" | "off" | "future";

/** Whether a day carries the habit's mark: done for a "do" habit, a slip for "avoid". */
export function isMarkedDay(
  type: "do" | "avoid" | "amount",
  state: HabitDayState,
): boolean {
  return type === "avoid" ? state === "slip" : state === "done";
}
