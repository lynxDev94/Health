import type { IsoDate } from "@/lib/dates/iso-date";
import { daysBetween } from "@/lib/dates/iso-date-math";
import { toDayNumber } from "@/lib/dates/iso-date";

function part(date: IsoDate, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    ...options,
  }).format(new Date(toDayNumber(date) * 86_400_000));
}

/** "Tue" within a week of today, "3 Dec" further out. */
function nearDay(date: IsoDate, today: IsoDate): string {
  return Math.abs(daysBetween(today, date)) <= 6
    ? part(date, { weekday: "short" })
    : `${part(date, { day: "numeric" })} ${part(date, { month: "short" })}`;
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
