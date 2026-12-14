import type { IsoDate } from "@/lib/dates/iso-date";

import {
  countsAsNext,
  effectiveList,
  inPausedProject,
  type LifeList,
  type TaskProjectStatus,
} from "./effective-list";

export type FocusTask = {
  id: string;
  list: LifeList;
  starred: boolean;
  top3Rank: number | null;
  top3Date: IsoDate | null;
  dueDate: IsoDate | null;
  showFrom: IsoDate | null;
  /** for a stable order among equals (oldest first) */
  createdAt: string;
  /** its project's status: a Someday or Done project's task shows only when chosen */
  projectStatus?: TaskProjectStatus | null;
};

/** Why a task is on Focus besides the top 3, in the order they're listed. */
export type FocusReason = "overdue" | "due_today" | "from_today" | "starred";

export type FocusView<T extends FocusTask> = {
  /** today's top 3, by rank */
  top3: T[];
  /** everything else on Focus: overdue, due today, scheduled for today, starred */
  also: { task: T; reason: FocusReason }[];
};

/**
 * Focus for `today` from the user's open tasks: the top 3 picked for today, then the
 * rest that belongs there. Someday and tasks still hidden in Scheduled never show; a
 * top 3 rank from an earlier day is ignored.
 */
export function focusView<T extends FocusTask>(
  openTasks: readonly T[],
  today: IsoDate,
): FocusView<T> {
  const top3 = openTasks
    .filter((task) => isTop3On(task, today))
    .sort((a, b) => (a.top3Rank ?? 0) - (b.top3Rank ?? 0));

  const also = openTasks
    .filter((task) => !isTop3On(task, today))
    .flatMap((task) => {
      const reason = focusReason(task, today);
      return reason ? [{ task, reason }] : [];
    })
    .sort((a, b) => compareFocus(a, b));

  return { top3, also };
}

/** Someday and tasks still hidden in Scheduled are never on Focus, not even as a top 3. */
function canBeOnFocus(task: FocusTask, today: IsoDate): boolean {
  const list = effectiveList(task, today);
  return list !== "someday" && list !== "scheduled";
}

export function isTop3On(task: FocusTask, today: IsoDate): boolean {
  return (
    task.top3Rank !== null &&
    task.top3Date === today &&
    canBeOnFocus(task, today)
  );
}

/**
 * Why the task is on Focus today, or null if it isn't. Any list but Someday and hidden
 * Scheduled counts: a starred inbox item (captured with Focus on) or a waiting task that
 * is due shows too. A task in a paused project (Someday or Done) shows only when starred:
 * a due date alone doesn't bring it in.
 */
export function focusReason(
  task: FocusTask,
  today: IsoDate,
): FocusReason | null {
  if (!canBeOnFocus(task, today)) return null;
  if (inPausedProject(task) && !task.starred) return null;
  if (task.dueDate !== null && task.dueDate < today) return "overdue";
  if (task.dueDate === today) return "due_today";
  if (task.list === "scheduled" && task.showFrom === today) return "from_today";
  if (task.starred) return "starred";
  return null;
}

const REASON_ORDER: Record<FocusReason, number> = {
  overdue: 0,
  due_today: 1,
  from_today: 2,
  starred: 3,
};

function compareFocus<T extends FocusTask>(
  a: { task: T; reason: FocusReason },
  b: { task: T; reason: FocusReason },
): number {
  const byReason = REASON_ORDER[a.reason] - REASON_ORDER[b.reason];
  if (byReason !== 0) return byReason;
  // Oldest due date first among overdue ones.
  const byDue = (a.task.dueDate ?? "").localeCompare(b.task.dueDate ?? "");
  if (byDue !== 0) return byDue;
  return a.task.createdAt.localeCompare(b.task.createdAt);
}

/**
 * What Health's Today card shows: today's top 3, or the first three of the rest when no
 * top 3 is picked yet; plus how many tasks are on Focus in all.
 */
export function focusPreview<T extends FocusTask>(
  view: FocusView<T>,
  size = 3,
): { tasks: T[]; total: number } {
  const total = view.top3.length + view.also.length;
  const tasks =
    view.top3.length > 0
      ? view.top3
      : view.also.slice(0, size).map(({ task }) => task);
  return { tasks, total };
}

/**
 * What "Pick today's 3" offers, in order: today's current picks, then the rest of Focus
 * (overdue and due today first, then scheduled for today and starred), then — behind
 * "Pick from all of Next" — every other task that shows in Next today.
 */
export function top3Candidates<T extends FocusTask>(
  openTasks: readonly T[],
  today: IsoDate,
): { suggested: T[]; more: T[] } {
  const view = focusView(openTasks, today);
  const suggested = [...view.top3, ...view.also.map(({ task }) => task)];
  const offered = new Set(suggested.map((task) => task.id));
  const more = openTasks.filter(
    (task) => !offered.has(task.id) && countsAsNext(task, today),
  );
  return { suggested, more };
}
