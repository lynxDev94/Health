import {
  addDays,
  daysBetween,
  startOfIsoWeek,
} from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { Habit, HabitLog } from "@/lib/habits/types";

import { type HabitDayState, isMarkedDay } from "./day-mark";
import { type LogIndex, logOn } from "./log-index";
import { isDoneOn, isScheduledOn } from "./schedule";

export { type HabitDayState, isMarkedDay };

export type HabitDay = { date: IsoDate; state: HabitDayState };

/** How far back a day can be ticked, unticked or marked as a slip: the last 7 days. */
export const EDITABLE_HABIT_DAYS = 7;

export function habitDayState(
  habit: Pick<Habit, "type" | "target" | "frequency" | "days" | "startDate">,
  log: Pick<HabitLog, "value" | "slip"> | undefined,
  date: IsoDate,
  today: IsoDate,
): HabitDayState {
  if (date > today) return "future";
  if (!isScheduledOn(habit, date)) return "off";
  if (habit.type === "avoid") {
    if (log?.slip) return "slip";
    return date === today ? "open" : "done";
  }
  if (isDoneOn(habit, log)) return "done";
  if (date === today || habit.frequency === "per_week") return "open";
  return "missed";
}

/** Monday-first grid of the last `weeks` ISO weeks for one habit (the heatmap's shape). */
export function habitDays(
  habit: Habit,
  logs: LogIndex,
  today: IsoDate,
  weeks = 5,
): HabitDay[] {
  const first = addDays(startOfIsoWeek(today), -7 * (weeks - 1));
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const date = addDays(first, i);
    return {
      date,
      state: habitDayState(habit, logOn(logs, habit.id, date), date, today),
    };
  });
}

/**
 * Whether a day can be changed after the fact: today and the 6 days before, when the
 * habit is scheduled that day (so not before its start). Amount habits log with "+"
 * only, so their days can't be toggled.
 */
export function canEditHabitDay(
  habit: Pick<Habit, "type" | "startDate" | "frequency" | "days">,
  date: IsoDate,
  today: IsoDate,
): boolean {
  if (habit.type === "amount" || !isScheduledOn(habit, date)) return false;
  const age = daysBetween(date, today);
  return age >= 0 && age < EDITABLE_HABIT_DAYS;
}

/** The state a day shows once its mark is set or cleared (what a tap will lead to). */
export function markedDayState(
  habit: Pick<Habit, "type" | "target" | "frequency" | "days" | "startDate">,
  date: IsoDate,
  today: IsoDate,
  marked: boolean,
): HabitDayState {
  const log = marked
    ? { value: null, slip: habit.type === "avoid" }
    : undefined;
  return habitDayState(habit, log, date, today);
}
