import { addDays } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { Habit } from "@/lib/habits/types";

import { type LogIndex, logOn } from "./log-index";
import { isDoneOn, isScheduledOn } from "./schedule";

/**
 * Share of due habit-days done from `from` to `to` (inclusive), 0–100, or null when
 * nothing was due. Counted like the heatmap: a per-week habit counts only on days it
 * was done.
 */
export function habitDoneShare(
  habits: readonly Habit[],
  logs: LogIndex,
  from: IsoDate,
  to: IsoDate,
): number | null {
  let due = 0;
  let done = 0;
  for (let date = from; date <= to; date = addDays(date, 1)) {
    for (const habit of habits) {
      if (!isScheduledOn(habit, date)) continue;
      const isDone = isDoneOn(habit, logOn(logs, habit.id, date));
      if (habit.frequency === "per_week" && !isDone) continue;
      due += 1;
      if (isDone) done += 1;
    }
  }
  return due === 0 ? null : Math.round((done / due) * 100);
}
