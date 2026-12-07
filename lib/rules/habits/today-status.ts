import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { Habit } from "@/lib/habits/types";

import { type LogIndex, logOn } from "./log-index";
import { isDoneOn, isScheduledOn } from "./schedule";

/** Distinct days this ISO week (Mon … `upTo`) on which the habit was done. */
export function weekDoneCount(
  habit: Habit,
  logs: LogIndex,
  upTo: IsoDate,
): number {
  let count = 0;
  for (let date = startOfIsoWeek(upTo); date <= upTo; date = addDays(date, 1)) {
    if (
      date >= habit.startDate &&
      habit.type !== "avoid" &&
      isDoneOn(habit, logOn(logs, habit.id, date))
    ) {
      count += 1;
    }
  }
  return count;
}

export function isDoneToday(
  habit: Habit,
  logs: LogIndex,
  today: IsoDate,
): boolean {
  return isDoneOn(habit, logOn(logs, habit.id, today));
}

/**
 * Whether the habit belongs in today's "x of y". Per-week habits stay due until
 * the weekly target is met (and still count on the day they complete it).
 */
export function isDueToday(
  habit: Habit,
  logs: LogIndex,
  today: IsoDate,
): boolean {
  if (!isScheduledOn(habit, today)) return false;
  if (habit.frequency !== "per_week") return true;
  if (isDoneToday(habit, logs, today)) return true;
  // Today isn't done, so this counts only earlier days of this week.
  return weekDoneCount(habit, logs, today) < (habit.perWeekTarget ?? 1);
}

export type TodaySummary = { done: number; due: number };

export function todaySummary(
  habits: readonly Habit[],
  logs: LogIndex,
  today: IsoDate,
): TodaySummary {
  let done = 0;
  let due = 0;
  for (const habit of habits) {
    if (!isDueToday(habit, logs, today)) continue;
    due += 1;
    if (isDoneToday(habit, logs, today)) done += 1;
  }
  return { done, due };
}
