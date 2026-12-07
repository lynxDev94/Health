import { isoWeekday } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { Habit, HabitLog } from "@/lib/habits/types";

type ScheduleFields = Pick<Habit, "frequency" | "days" | "startDate">;

/** Whether the habit expects activity on this date (per-week habits: any day). */
export function isScheduledOn(habit: ScheduleFields, date: IsoDate): boolean {
  if (date < habit.startDate) return false;
  if (habit.frequency === "set_days") {
    return (habit.days ?? []).includes(isoWeekday(date) as never);
  }
  return true;
}

/**
 * Whether the habit counts as done on a date, given that day's log (if any).
 * do: a log exists. amount: value reached the target. avoid: no slip logged.
 */
export function isDoneOn(
  habit: Pick<Habit, "type" | "target">,
  log: Pick<HabitLog, "value" | "slip"> | undefined,
): boolean {
  switch (habit.type) {
    case "do":
      return log !== undefined;
    case "amount":
      return (log?.value ?? 0) >= (habit.target ?? Number.POSITIVE_INFINITY);
    case "avoid":
      return !(log?.slip ?? false);
  }
}
