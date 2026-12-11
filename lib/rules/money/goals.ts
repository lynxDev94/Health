import type { IsoDate } from "@/lib/dates/iso-date";
import { daysBetween } from "@/lib/dates/iso-date-math";

/**
 * Goals (24c, 24d) and the payday split (23b). Goals only track what was put aside:
 * nothing moves between accounts. Money is integer cents.
 */

export type GoalEntry = { amountCents: number; occurredOn: IsoDate };

export type GoalInput = {
  targetCents: number;
  /** "By Sep 2027": the month's first day; null = no date */
  targetMonth: IsoDate | null;
  /** the day the goal was made (the start of its straight line) */
  createdOn: IsoDate;
  entries: readonly GoalEntry[];
};

export type GoalProgress = {
  savedCents: number;
  /** 0–100, whole */
  percent: number;
  /** the day the running total first reached the target, while it still does */
  reachedOn: IsoDate | null;
  /** what to put aside each month to make it (whole euros, rounded up); null without a date */
  monthlyNeedCents: number | null;
  /** saved at least the straight-line share from making the goal to its date; null without one */
  onTrack: boolean | null;
};

/** Whole months from `today`'s month to `targetMonth` (at least 1). */
export function monthsLeft(today: IsoDate, targetMonth: IsoDate): number {
  const index = (date: IsoDate) =>
    Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  return Math.max(1, index(targetMonth) - index(today));
}

/** The last day of `month` (any day in it). */
function monthEnd(month: IsoDate): IsoDate {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return `${month.slice(0, 7)}-${String(last).padStart(2, "0")}`;
}

function ceilEuros(cents: number): number {
  return Math.ceil(cents / 100) * 100;
}

/** What each month needs to make the date: (target − saved) ÷ months left, whole euros up. */
export function monthlyNeedCents(
  targetCents: number,
  savedCents: number,
  targetMonth: IsoDate,
  today: IsoDate,
): number {
  const left = Math.max(0, targetCents - savedCents);
  return ceilEuros(left / monthsLeft(today, targetMonth));
}

export function goalProgress(goal: GoalInput, today: IsoDate): GoalProgress {
  const ordered = [...goal.entries].sort((a, b) =>
    a.occurredOn.localeCompare(b.occurredOn),
  );
  let running = 0;
  let reachedOn: IsoDate | null = null;
  for (const entry of ordered) {
    running += entry.amountCents;
    if (running >= goal.targetCents) reachedOn ??= entry.occurredOn;
    else reachedOn = null;
  }
  const savedCents = running;
  const percent = Math.max(
    0,
    Math.min(100, Math.floor((savedCents / goal.targetCents) * 100)),
  );
  if (goal.targetMonth === null || reachedOn !== null)
    return {
      savedCents,
      percent,
      reachedOn,
      monthlyNeedCents: goal.targetMonth === null ? null : 0,
      onTrack: goal.targetMonth === null ? null : true,
    };

  const monthlyNeed = monthlyNeedCents(
    goal.targetCents,
    savedCents,
    goal.targetMonth,
    today,
  );
  const end = monthEnd(goal.targetMonth);
  const total = Math.max(1, daysBetween(goal.createdOn, end));
  const elapsed = Math.min(
    total,
    Math.max(0, daysBetween(goal.createdOn, today)),
  );
  const share = Math.floor((goal.targetCents * elapsed) / total);
  return {
    savedCents,
    percent,
    reachedOn,
    monthlyNeedCents: monthlyNeed,
    onTrack: savedCents >= share,
  };
}

/** Payday split steps (23b): €10. */
export const SPLIT_STEP_CENTS = 1000;

function ceilStep(cents: number): number {
  return Math.ceil(cents / SPLIT_STEP_CENTS) * SPLIT_STEP_CENTS;
}

function floorStep(cents: number): number {
  return Math.floor(cents / SPLIT_STEP_CENTS) * SPLIT_STEP_CENTS;
}

export type SplitGoal = {
  id: string;
  targetCents: number;
  savedCents: number;
  /** goals with a date: their monthly need */
  monthlyNeedCents: number | null;
  /** goals without a date: what the last payday put in */
  lastPaydayCents: number | null;
};

/**
 * "Put aside this time" (23b): a suggestion per goal in €10 steps. A dated goal gets its
 * monthly need, one without a date what the last payday gave it (else nothing); never
 * more than it still needs. If they don't fit in the savings, the later goals give way.
 */
export function suggestSplit(
  savingsCents: number,
  goals: readonly SplitGoal[],
): Map<string, number> {
  const split = new Map<string, number>();
  let room = floorStep(Math.max(0, savingsCents));
  for (const goal of goals) {
    const left = goal.targetCents - goal.savedCents;
    const wanted =
      left <= 0
        ? 0
        : Math.min(
            ceilStep(goal.monthlyNeedCents ?? goal.lastPaydayCents ?? 0),
            ceilStep(left),
          );
    const amount = Math.min(wanted, room);
    split.set(goal.id, amount);
    room -= amount;
  }
  return split;
}

export type Balance = {
  accountId: string;
  balanceCents: number;
  asOf: IsoDate;
};

export type NetWorth = {
  totalCents: number;
  /** the newest balance's day; null without balances */
  updatedOn: IsoDate | null;
  /** vs a month ago, over the accounts that had a balance then */
  change: { cents: number; since: IsoDate } | null;
};

/** The same day a month earlier (the month's last day when shorter). */
export function monthBefore(date: IsoDate): IsoDate {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  const last = new Date(Date.UTC(prev.y, prev.m, 0)).getUTCDate();
  return `${prev.y}-${String(prev.m).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

function latestOn(
  balances: readonly Balance[],
  accountId: string,
  day: IsoDate,
): Balance | null {
  let best: Balance | null = null;
  for (const balance of balances)
    if (
      balance.accountId === accountId &&
      balance.asOf <= day &&
      (!best || balance.asOf > best.asOf)
    )
      best = balance;
  return best;
}

/**
 * Net worth (22a): the sum of each live account's latest balance, and the change since a
 * month ago over the accounts that already had a balance then (a new account isn't a
 * gain).
 */
export function netWorth(
  accountIds: readonly string[],
  balances: readonly Balance[],
  today: IsoDate,
): NetWorth {
  let totalCents = 0;
  let updatedOn: IsoDate | null = null;
  let nowKnown = 0;
  let thenKnown = 0;
  let compared = 0;
  const since = monthBefore(today);
  for (const id of accountIds) {
    const latest = latestOn(balances, id, today);
    if (!latest) continue;
    totalCents += latest.balanceCents;
    if (!updatedOn || latest.asOf > updatedOn) updatedOn = latest.asOf;
    const then = latestOn(balances, id, since);
    if (then) {
      nowKnown += latest.balanceCents;
      thenKnown += then.balanceCents;
      compared++;
    }
  }
  return {
    totalCents,
    updatedOn,
    change: compared > 0 ? { cents: nowKnown - thenKnown, since } : null,
  };
}
