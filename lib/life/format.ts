import type { IsoDate } from "@/lib/dates/iso-date";
import { toDayNumber } from "@/lib/dates/iso-date";
import { daysBetween } from "@/lib/dates/iso-date-math";
import type { FocusReason } from "@/lib/rules/gtd/focus";

// Dates are calendar days: format them in UTC so the server's zone can't move them.
const WEEKDAY = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
});
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

function asInstant(date: IsoDate): Date {
  return new Date(toDayNumber(date) * 86_400_000);
}

/** "Tue" within a week of today, "3 Dec" further out. */
function nearDay(date: IsoDate, today: IsoDate): string {
  const format = Math.abs(daysBetween(today, date)) <= 6 ? WEEKDAY : DAY_MONTH;
  return format.format(asInstant(date));
}

/** "due today", "due tomorrow", "due Fri", "due 11 Jan", or "overdue since Tue". */
export function dueLabel(due: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, due);
  if (days < 0) return `overdue since ${nearDay(due, today)}`;
  if (days === 0) return "due today";
  if (days === 1) return "due tomorrow";
  return `due ${nearDay(due, today)}`;
}

/** "@computer" */
export function tagLabel(name: string): string {
  return `@${name}`;
}

type MetaTask = {
  projectName: string | null;
  dueDate: IsoDate | null;
  tags: readonly string[];
};

/** The grey line under a task title: its project, then the due date or its first tag. */
export function taskMeta(task: MetaTask, today: IsoDate): string {
  const detail =
    task.dueDate !== null
      ? dueLabel(task.dueDate, today)
      : task.tags[0] !== undefined
        ? tagLabel(task.tags[0])
        : null;
  return [task.projectName, detail].filter(Boolean).join(" · ");
}

type FocusDetailTask = MetaTask & { dueDate: IsoDate | null };

/**
 * The line under a task in Focus's "also" list: its project, then why it's there
 * ("overdue since Tue", "due today", "scheduled for today"); starred ones show the usual
 * meta line.
 */
export function focusDetail(
  task: FocusDetailTask,
  reason: FocusReason,
  today: IsoDate,
): string {
  if (reason === "starred") return taskMeta(task, today);
  const why =
    reason === "from_today" || task.dueDate === null
      ? "scheduled for today"
      : dueLabel(task.dueDate, today);
  return [task.projectName, why].filter(Boolean).join(" · ");
}
