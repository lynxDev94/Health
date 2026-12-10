import type { IsoDate } from "@/lib/dates/iso-date";
import { toDayNumber } from "@/lib/dates/iso-date";
import { daysBetween } from "@/lib/dates/iso-date-math";
import { tagLabel } from "./tag-label";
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

export { tagLabel } from "./tag-label";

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

const MONTH = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
});
const MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

/** Waiting: "follow up today", "follow up since Tue", "follow up Mon 14". */
export function followUpLabel(date: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, date);
  if (days < 0) return `follow up since ${nearDay(date, today)}`;
  if (days === 0) return "follow up today";
  if (days === 1) return "follow up tomorrow";
  const { day, weekday } = dayBlock(date);
  return `follow up ${weekday} ${day}`;
}

/** Scheduled's date block: { day: "11", weekday: "Fri" }. */
export function dayBlock(date: IsoDate): { day: string; weekday: string } {
  return {
    day: String(Number(date.slice(8))),
    weekday: WEEKDAY.format(asInstant(date)),
  };
}

/** "January" for a month of this year, "January 2028" for another (month = "2028-01"). */
export function monthLabel(month: string, today: IsoDate): string {
  const format = month.slice(0, 4) === today.slice(0, 4) ? MONTH : MONTH_YEAR;
  return format.format(asInstant(`${month}-01`));
}

/** A project's aim date: "by 31 Dec", with the year when it isn't this year's. */
export function aimLabel(date: IsoDate, today: IsoDate): string {
  const dayMonth = DAY_MONTH.format(asInstant(date));
  return date.slice(0, 4) === today.slice(0, 4)
    ? `by ${dayMonth}`
    : `by ${dayMonth} ${date.slice(0, 4)}`;
}

/** When a note was last edited: "today", "yesterday", "Tue", "3 Dec". */
export function dayLabel(date: IsoDate, today: IsoDate): string {
  const days = daysBetween(date, today);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return nearDay(date, today);
}

/** How long a task has waited: "today", "1 day", "5 days". */
export function waitingAge(since: IsoDate, today: IsoDate): string {
  const days = Math.max(0, daysBetween(since, today));
  if (days === 0) return "today";
  return days === 1 ? "1 day" : `${days} days`;
}

/** "Sun 13 Dec": a day with its weekday, as on the weekly review. */
export function weekdayDate(date: IsoDate): string {
  const instant = asInstant(date);
  return `${WEEKDAY.format(instant)} ${DAY_MONTH.format(instant)}`;
}

/** "1 item" / "3 items". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
