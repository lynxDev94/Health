import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, daysBetween } from "@/lib/dates/iso-date-math";

/**
 * Money maths for the pay-period budget. Money is integer cents throughout; "today" is
 * the user's day (lib/dates/user-today.ts), passed in.
 *
 * A period starts the day a salary arrives and runs until the next one starts.
 * Planned = salary − savings; left = planned − spent (negative when over).
 */

export type Period = {
  startDate: IsoDate;
  salaryCents: number;
  savingsCents: number;
};

export type Expense = {
  amountCents: number;
  categoryId: string;
  occurredOn: IsoDate;
};

/** Finished periods needed before "usual" amounts and the Set limits card appear. */
export const USUAL_PERIODS = 3;
/** Limits move in €10 steps and suggestions round up to the next €10. */
export const LIMIT_STEP_CENTS = 1000;
/** Suggested limit = usual + 5 % (a percentage, so the maths stays in integers). */
const SUGGESTION_PERCENT = 105;
/** A salary this many days (or fewer) before the usual payday came early for it. */
const EARLY_SALARY_DAYS = 5;
/** How long "Not now" hides the Set limits card. */
export const LIMITS_PROMPT_SNOOZE_DAYS = 30;

export function plannedCents(
  period: Pick<Period, "salaryCents" | "savingsCents">,
) {
  return period.salaryCents - period.savingsCents;
}

export function leftCents(planned: number, spent: number): number {
  return planned - spent;
}

/** Periods oldest first (the order every other function here expects). */
export function sortPeriods<T extends Pick<Period, "startDate">>(
  periods: readonly T[],
): T[] {
  return [...periods].sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** Index of the period `today` falls in (the latest one started), or -1 before the first. */
export function currentPeriodIndex(
  periods: readonly Pick<Period, "startDate">[],
  today: IsoDate,
): number {
  return periods.findLastIndex((period) => period.startDate <= today);
}

/** Where period `index` ends (exclusive): the next period's start, or null while open. */
export function periodEnd(
  periods: readonly Pick<Period, "startDate">[],
  index: number,
): IsoDate | null {
  return periods[index + 1]?.startDate ?? null;
}

/** Day 1 is the start date. */
export function dayOfPeriod(startDate: IsoDate, today: IsoDate): number {
  return daysBetween(startDate, today) + 1;
}

function inRange(date: IsoDate, start: IsoDate, end: IsoDate | null): boolean {
  return date >= start && (end === null || date < end);
}

/** Total spent from `start` up to (not including) `end`; an open period has end null. */
export function spentBetween(
  expenses: readonly Expense[],
  start: IsoDate,
  end: IsoDate | null,
): number {
  let total = 0;
  for (const expense of expenses) {
    if (inRange(expense.occurredOn, start, end)) total += expense.amountCents;
  }
  return total;
}

/** Spent per category from `start` up to `end`; categories with nothing are absent. */
export function spentByCategory(
  expenses: readonly Expense[],
  start: IsoDate,
  end: IsoDate | null,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const expense of expenses) {
    if (!inRange(expense.occurredOn, start, end)) continue;
    totals.set(
      expense.categoryId,
      (totals.get(expense.categoryId) ?? 0) + expense.amountCents,
    );
  }
  return totals;
}

/** Periods that have ended (a later one started). */
export function finishedPeriodCount(periods: readonly unknown[]): number {
  return Math.max(0, periods.length - 1);
}

function daysInMonth(year: number, month: number): number {
  // month is 1–12; day 0 of the next month is this month's last day.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The payday in a month: `paydayDay`, or the month's last day when it is shorter. */
function paydayInMonth(
  year: number,
  month: number,
  paydayDay: number,
): IsoDate {
  const day = Math.min(paydayDay, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The first usual payday on or after `from`. */
export function paydayOnOrAfter(paydayDay: number, from: IsoDate): IsoDate {
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  for (;;) {
    const candidate = paydayInMonth(year, month, paydayDay);
    if (candidate >= from) return candidate;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

/**
 * When the next salary is expected. With two or more finished periods: the current
 * start plus their typical length (the average of the last three), which follows a
 * salary that comes early on weekends or every four weeks. Otherwise the next usual
 * payday after the current start, skipped when it is at most five days away (that
 * salary came early for it). Before any period: the next usual payday.
 */
export function expectedPayday(
  periodStarts: readonly IsoDate[],
  paydayDay: number,
  today: IsoDate,
): IsoDate {
  const current = periodStarts.at(-1);
  if (current === undefined) return paydayOnOrAfter(paydayDay, today);
  const lengths = periodStarts
    .slice(1)
    .map((start, i) => daysBetween(periodStarts[i] ?? start, start));
  const recent = lengths.slice(-USUAL_PERIODS);
  if (recent.length >= 2) {
    const typical = Math.round(
      recent.reduce((sum, length) => sum + length, 0) / recent.length,
    );
    return addDays(current, typical);
  }
  const next = paydayOnOrAfter(paydayDay, addDays(current, 1));
  // Paid a few days early (a weekend payday): that early salary was this month's.
  return daysBetween(current, next) <= EARLY_SALARY_DAYS
    ? paydayOnOrAfter(paydayDay, addDays(next, 1))
    : next;
}

/**
 * The days a salary (period `index`, oldest first) may move to: after the previous
 * salary, before the next one, and not after today. min is null for the first salary.
 */
export function salaryDateBounds(
  periods: readonly Pick<Period, "startDate">[],
  index: number,
  today: IsoDate,
): { min: IsoDate | null; max: IsoDate } {
  const previous = periods[index - 1];
  const next = periods[index + 1];
  const beforeNext = next ? addDays(next.startDate, -1) : today;
  return {
    min: previous ? addDays(previous.startDate, 1) : null,
    max: beforeNext < today ? beforeNext : today,
  };
}

/** Days left until the expected payday, at least 1 (today counts when it's due or late). */
export function daysUntilPayday(today: IsoDate, payday: IsoDate): number {
  return Math.max(1, daysBetween(today, payday));
}

/** Left spread over the days to payday (whole cents, down); null when nothing is left. */
export function safePerDayCents(
  left: number,
  today: IsoDate,
  payday: IsoDate,
): number | null {
  if (left <= 0) return null;
  return Math.floor(left / daysUntilPayday(today, payday));
}

/** The "Salary arrived?" banner: from the expected payday until a new period starts. */
export function salaryDue(today: IsoDate, payday: IsoDate): boolean {
  return today >= payday;
}

/**
 * What each category usually costs a period: the average of the last three finished
 * periods (a period without spending counts as 0). Null until there are three.
 */
export function usualByCategory(
  periods: readonly Pick<Period, "startDate">[],
  expenses: readonly Expense[],
  categoryIds: readonly string[],
): Map<string, number> | null {
  const finished = finishedPeriodCount(periods);
  if (finished < USUAL_PERIODS) return null;
  const totals = new Map<string, number>(categoryIds.map((id) => [id, 0]));
  for (let i = finished - USUAL_PERIODS; i < finished; i++) {
    const start = periods[i]?.startDate;
    if (start === undefined) continue;
    const spent = spentByCategory(expenses, start, periodEnd(periods, i));
    for (const id of categoryIds) {
      totals.set(id, (totals.get(id) ?? 0) + (spent.get(id) ?? 0));
    }
  }
  return new Map(
    [...totals].map(([id, total]) => [id, Math.round(total / USUAL_PERIODS)]),
  );
}

/** A limit from what's usual: +5 %, rounded up to the next €10 (at least €10). */
export function suggestedLimitCents(usualCents: number): number {
  const withMargin = Math.ceil((usualCents * SUGGESTION_PERCENT) / 100);
  return Math.max(
    LIMIT_STEP_CENTS,
    Math.ceil(withMargin / LIMIT_STEP_CENTS) * LIMIT_STEP_CENTS,
  );
}

/** One €10 step up or down from `cents`, landing on the €10 grid, never below €10. */
export function stepLimitCents(cents: number, direction: -1 | 1): number {
  const next =
    direction === 1
      ? Math.floor(cents / LIMIT_STEP_CENTS) * LIMIT_STEP_CENTS +
        LIMIT_STEP_CENTS
      : Math.ceil(cents / LIMIT_STEP_CENTS) * LIMIT_STEP_CENTS -
        LIMIT_STEP_CENTS;
  return Math.max(LIMIT_STEP_CENTS, next);
}

/** Home's Set limits card: three finished periods, a category without a limit, not snoozed. */
export function showSetLimitsCard(input: {
  finishedPeriods: number;
  anyWithoutLimit: boolean;
  hiddenUntil: IsoDate | null;
  today: IsoDate;
}): boolean {
  return (
    input.finishedPeriods >= USUAL_PERIODS &&
    input.anyWithoutLimit &&
    (input.hiddenUntil === null || input.today >= input.hiddenUntil)
  );
}
