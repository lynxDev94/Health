import type { IsoDate } from "@/lib/dates/iso-date";

export const LIFE_LISTS = [
  "inbox",
  "next",
  "waiting",
  "scheduled",
  "someday",
] as const;
export type LifeList = (typeof LIFE_LISTS)[number];

type ListedTask = { list: LifeList; showFrom: IsoDate | null };

/**
 * The list a task shows in on `today`: a scheduled task is hidden until its show_from
 * day, then it counts as Next. Worked out on read, so no job has to move rows.
 */
export function effectiveList(task: ListedTask, today: IsoDate): LifeList {
  if (task.list !== "scheduled") return task.list;
  return task.showFrom !== null && task.showFrom <= today
    ? "next"
    : "scheduled";
}

/** Still hidden in Scheduled (its day hasn't come yet). */
export function isHiddenScheduled(task: ListedTask, today: IsoDate): boolean {
  return effectiveList(task, today) === "scheduled";
}
