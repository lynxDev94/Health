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

export type TaskProjectStatus = "active" | "someday" | "done";

type ProjectLinkedTask = {
  /** the task's project's status; null without a (live) project */
  projectStatus?: TaskProjectStatus | null;
};

/**
 * In a project that is on Someday or Done. The task keeps its own list, so it comes back
 * as soon as the project is Active again; until then it stays out of Next.
 */
export function inPausedProject(task: ProjectLinkedTask): boolean {
  return task.projectStatus != null && task.projectStatus !== "active";
}

/** Shows in Next today: Next (or Scheduled from today) and not in a paused project. */
export function countsAsNext(
  task: ListedTask & ProjectLinkedTask,
  today: IsoDate,
): boolean {
  return effectiveList(task, today) === "next" && !inPausedProject(task);
}
