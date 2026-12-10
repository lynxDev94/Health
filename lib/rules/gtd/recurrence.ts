import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, daysBetween, isoWeekday } from "@/lib/dates/iso-date-math";

/** How a task repeats. Weekdays are ISO: 1 = Monday … 7 = Sunday. */
export type RepeatRule =
  | { kind: "daily" }
  | { kind: "weekly"; weekdays: number[] }
  | { kind: "monthly"; monthDay: number }
  | { kind: "after_completion"; everyDays: number };

/**
 * The next date a repeating task comes back, when it's completed on `today` (the user's
 * day, from the day-boundary rule). Fixed schedules give the first matching day after
 * both the task's own date and today: missed days are skipped, and finishing early
 * doesn't bring the same day back. "Every N days" counts from the day it was done.
 */
export function nextOccurrence(
  rule: RepeatRule,
  anchor: IsoDate | null,
  today: IsoDate,
): IsoDate {
  if (rule.kind === "after_completion") return addDays(today, rule.everyDays);
  const after = anchor !== null && anchor > today ? anchor : today;
  switch (rule.kind) {
    case "daily":
      return addDays(after, 1);
    case "weekly":
      return nextWeekday(rule.weekdays, after);
    case "monthly":
      return nextMonthDay(rule.monthDay, after);
  }
}

function nextWeekday(weekdays: readonly number[], after: IsoDate): IsoDate {
  for (let step = 1; step <= 7; step += 1) {
    const day = addDays(after, step);
    if (weekdays.includes(isoWeekday(day))) return day;
  }
  throw new Error("A weekly rule needs at least one weekday.");
}

/** Day N of the month, or its last day when the month is shorter (31 → 28 Feb). */
function nextMonthDay(monthDay: number, after: IsoDate): IsoDate {
  const [year, month] = after.split("-").map(Number) as [number, number];
  const thisMonth = monthDate(year, month, monthDay);
  if (thisMonth > after) return thisMonth;
  return month === 12
    ? monthDate(year + 1, 1, monthDay)
    : monthDate(year, month + 1, monthDay);
}

function monthDate(year: number, month: number, monthDay: number): IsoDate {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(monthDay, lastDay);
  return `${year}-${pad(month)}-${pad(day)}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The next copy's dates. The due date moves if there is one, otherwise show-from; with
 * both, show-from keeps its distance before the due date. With neither, the copy shows
 * up on the next date (as a show-from day).
 */
export function nextRepeatDates(
  task: { dueDate: IsoDate | null; showFrom: IsoDate | null },
  rule: RepeatRule,
  today: IsoDate,
): { dueDate: IsoDate | null; showFrom: IsoDate | null } {
  const next = nextOccurrence(rule, task.dueDate ?? task.showFrom, today);
  if (task.dueDate === null) return { dueDate: null, showFrom: next };
  const showFrom =
    task.showFrom === null
      ? null
      : addDays(next, -daysBetween(task.showFrom, task.dueDate));
  return { dueDate: next, showFrom };
}

/** The repeat columns as a rule, or null for a task that doesn't repeat (or an unknown kind). */
export function repeatRuleOf(row: {
  repeatKind: string | null;
  repeatWeekdays: number[] | null;
  repeatMonthDay: number | null;
  repeatEveryDays: number | null;
}): RepeatRule | null {
  switch (row.repeatKind) {
    case "daily":
      return { kind: "daily" };
    case "weekly":
      return row.repeatWeekdays && row.repeatWeekdays.length > 0
        ? { kind: "weekly", weekdays: row.repeatWeekdays }
        : null;
    case "monthly":
      return row.repeatMonthDay === null
        ? null
        : { kind: "monthly", monthDay: row.repeatMonthDay };
    case "after_completion":
      return row.repeatEveryDays === null
        ? null
        : { kind: "after_completion", everyDays: row.repeatEveryDays };
    default:
      return null;
  }
}
