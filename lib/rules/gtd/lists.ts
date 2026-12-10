import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";

import { effectiveList, type LifeList } from "./effective-list";

type ListTask = { list: LifeList; showFrom: IsoDate | null };

/** Open tasks per list as shown today (Scheduled ones count as Next from their day). */
export function listCounts(
  tasks: readonly ListTask[],
  today: IsoDate,
): Record<LifeList, number> {
  const counts: Record<LifeList, number> = {
    inbox: 0,
    next: 0,
    waiting: 0,
    scheduled: 0,
    someday: 0,
  };
  for (const task of tasks) counts[effectiveList(task, today)] += 1;
  return counts;
}

export type FollowUp = "due" | "later" | "none";

/** Waiting: "due" once the follow-up day has come (Nudge shows), else "later". */
export function followUpState(
  followUpDate: IsoDate | null,
  today: IsoDate,
): FollowUp {
  if (followUpDate === null) return "none";
  return followUpDate <= today ? "due" : "later";
}

export type ScheduledGroup =
  | { kind: "this_week" }
  | { kind: "next_week" }
  /** "2027-01": the month of anything later */
  | { kind: "month"; month: string };

/**
 * Scheduled's sections: this ISO week, next week, then one per month. A date in a later
 * month that is still next week stays under "Next week".
 */
export function scheduledGroup(
  showFrom: IsoDate,
  today: IsoDate,
): ScheduledGroup {
  const nextMonday = addDays(startOfIsoWeek(today), 7);
  if (showFrom < nextMonday) return { kind: "this_week" };
  if (showFrom < addDays(nextMonday, 7)) return { kind: "next_week" };
  return { kind: "month", month: showFrom.slice(0, 7) };
}

export function scheduledGroupKey(group: ScheduledGroup): string {
  return group.kind === "month" ? group.month : group.kind;
}

/**
 * Groups items in order of first appearance. An item with several keys (a task with two
 * tags) shows in each group; one with none goes to `fallback`, which comes last.
 */
export function groupBy<T>(
  items: readonly T[],
  keysOf: (item: T) => readonly string[],
  fallback: string,
): { key: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  const rest: T[] = [];
  for (const item of items) {
    const keys = keysOf(item);
    if (keys.length === 0) rest.push(item);
    for (const key of keys) {
      const group = groups.get(key);
      if (group) group.push(item);
      else groups.set(key, [item]);
    }
  }
  const result = [...groups].map(([key, groupItems]) => ({
    key,
    items: groupItems,
  }));
  if (rest.length > 0) result.push({ key: fallback, items: rest });
  return result;
}

type ProjectTask = { list: LifeList; showFrom: IsoDate | null };

export type ProjectStats = {
  /** open tasks that count as Next today */
  next: number;
  done: number;
  /** open and done, not deleted */
  total: number;
  /** an active project with nothing in Next is stuck */
  noNextAction: boolean;
};

/** "2 next · 4/9 done" from a project's open tasks and how many are done. */
export function projectStats(
  openTasks: readonly ProjectTask[],
  done: number,
  status: "active" | "someday" | "done",
  today: IsoDate,
): ProjectStats {
  const next = openTasks.filter(
    (task) => effectiveList(task, today) === "next",
  ).length;
  return {
    next,
    done,
    total: openTasks.length + done,
    noNextAction: status === "active" && next === 0,
  };
}
