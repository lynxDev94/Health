import type { IsoDate } from "@/lib/dates/iso-date";
import {
  type GoalProgress,
  goalProgress,
  type NetWorth,
  netWorth,
  type SplitGoal,
  suggestSplit,
} from "@/lib/rules/money/goals";

import { formatEurosRounded } from "./amount";
import { formatGoalMonth, type MoneyAccount, type MoneyGoal } from "./goals";

/** Net worth over the user's live accounts. */
export function accountsNetWorth(
  accounts: readonly MoneyAccount[],
  today: IsoDate,
): NetWorth {
  return netWorth(
    accounts.map((account) => account.id),
    accounts.flatMap((account) =>
      account.balances.map((balance) => ({
        accountId: account.id,
        ...balance,
      })),
    ),
    today,
  );
}

export type GoalWithProgress = MoneyGoal & { progress: GoalProgress };

export function withProgress(
  goals: readonly MoneyGoal[],
  today: IsoDate,
): GoalWithProgress[] {
  return goals.map((goal) => ({
    ...goal,
    progress: goalProgress(goal, today),
  }));
}

/** What the last payday put in a goal (its newest payday entry), else null. */
export function lastPaydayCents(goal: MoneyGoal): number | null {
  for (let index = goal.entries.length - 1; index >= 0; index--) {
    const entry = goal.entries[index];
    if (entry?.periodId) return entry.amountCents;
  }
  return null;
}

/** A goal row in "Put aside this time" (23b). */
export type SplitRow = {
  id: string;
  name: string;
  color: string;
  /** "€223/mo to make Sep", "Needs €1,900 more" */
  hint: string;
  cents: number;
};

function splitHint(goal: GoalWithProgress): string {
  const { monthlyNeedCents, savedCents } = goal.progress;
  if (goal.targetMonth && monthlyNeedCents)
    return `${formatEurosRounded(monthlyNeedCents)}/mo to make ${formatGoalMonth(goal.targetMonth)}`;
  const left = goal.targetCents - savedCents;
  return left > 0 ? `Needs ${formatEurosRounded(left)} more` : "Reached";
}

function toSplitGoal(goal: GoalWithProgress): SplitGoal {
  return {
    id: goal.id,
    targetCents: goal.targetCents,
    savedCents: goal.progress.savedCents,
    monthlyNeedCents: goal.progress.monthlyNeedCents,
    lastPaydayCents: lastPaydayCents(goal),
  };
}

/** A new payday: the payday goals still short of their target, with suggestions. */
export function newPaydaySplit(
  goals: readonly GoalWithProgress[],
  savingsCents: number,
): SplitRow[] {
  const open = goals.filter(
    (goal) => goal.onPayday && goal.progress.reachedOn === null,
  );
  const suggested = suggestSplit(savingsCents, open.map(toSplitGoal));
  return open.map((goal) => ({
    id: goal.id,
    name: goal.name,
    color: goal.color,
    hint: splitHint(goal),
    cents: suggested.get(goal.id) ?? 0,
  }));
}

/**
 * Editing a salary: what its payday put in each goal, plus the other payday goals still
 * open (at €0). Hints count the goal's progress without this payday.
 */
export function editPaydaySplit(
  goals: readonly MoneyGoal[],
  periodId: string,
  today: IsoDate,
): SplitRow[] {
  const rows: SplitRow[] = [];
  for (const goal of goals) {
    const mine = goal.entries.find((entry) => entry.periodId === periodId);
    const without: GoalWithProgress = {
      ...goal,
      progress: goalProgress(
        {
          ...goal,
          entries: goal.entries.filter((entry) => entry !== mine),
        },
        today,
      ),
    };
    if (!mine && (!goal.onPayday || without.progress.reachedOn !== null))
      continue;
    rows.push({
      id: goal.id,
      name: goal.name,
      color: goal.color,
      hint: splitHint(without),
      cents: mine?.amountCents ?? 0,
    });
  }
  return rows;
}
