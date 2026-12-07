import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { Habit } from "@/lib/habits/types";

import { type LogIndex, logOn } from "./log-index";
import { isDoneOn, isScheduledOn } from "./schedule";

export type HeatLevel = 0 | 1 | 2 | 3;

export type HeatmapDay = {
  date: IsoDate;
  level: HeatLevel;
  isToday: boolean;
  isFuture: boolean;
};

/** Share of due habits done that day, as a level from 0 (none) to 3 (most). */
export function heatLevel(done: number, due: number): HeatLevel {
  if (due <= 0 || done <= 0) return 0;
  const ratio = done / due;
  if (ratio < 1 / 3) return 1;
  if (ratio < 2 / 3) return 2;
  return 3;
}

/**
 * Monday-first grid of the last `weeks` ISO weeks ending with the current one.
 * Per-week habits only count on days they were done, so they don't dim other days.
 */
export function heatmapDays(
  habits: readonly Habit[],
  logs: LogIndex,
  today: IsoDate,
  weeks = 5,
): HeatmapDay[] {
  const first = addDays(startOfIsoWeek(today), -7 * (weeks - 1));
  const days: HeatmapDay[] = [];
  for (let i = 0; i < weeks * 7; i += 1) {
    const date = addDays(first, i);
    let due = 0;
    let done = 0;
    if (date <= today) {
      for (const habit of habits) {
        if (!isScheduledOn(habit, date)) continue;
        const isDone = isDoneOn(habit, logOn(logs, habit.id, date));
        if (habit.frequency === "per_week" && !isDone) continue;
        due += 1;
        if (isDone) done += 1;
      }
    }
    days.push({
      date,
      level: heatLevel(done, due),
      isToday: date === today,
      isFuture: date > today,
    });
  }
  return days;
}
