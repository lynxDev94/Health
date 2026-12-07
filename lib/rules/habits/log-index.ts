import type { IsoDate } from "@/lib/dates/iso-date";
import type { HabitLog } from "@/lib/habits/types";

/** habitId -> date -> log, for O(1) lookups in the rules below. */
export type LogIndex = Map<string, Map<IsoDate, HabitLog>>;

export function indexLogs(logs: readonly HabitLog[]): LogIndex {
  const index: LogIndex = new Map();
  for (const log of logs) {
    let byDate = index.get(log.habitId);
    if (!byDate) {
      byDate = new Map();
      index.set(log.habitId, byDate);
    }
    byDate.set(log.date, log);
  }
  return index;
}

export function logOn(
  index: LogIndex,
  habitId: string,
  date: IsoDate,
): HabitLog | undefined {
  return index.get(habitId)?.get(date);
}
