import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AddGoalMoney } from "@/components/money/add-goal-money";
import { GoalCard } from "@/components/money/goal-card";
import {
  MoneyColumn,
  MoneyHeader,
  MoneyLabel,
} from "@/components/money/money-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { formatEurosRounded } from "@/lib/money/amount";
import { getMoneyGoals } from "@/lib/money/goal-queries";
import { withProgress } from "@/lib/money/goal-view";
import { formatMonthYear } from "@/lib/money/goals";

export const metadata: Metadata = { title: "Goals · Money" };

/** Goals (24c): what's put aside for each, Add money, New goal, and the reached ones. */
export default async function MoneyGoalsPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  const goals = withProgress(await getMoneyGoals(user.id), today);
  const open = goals.filter((goal) => goal.progress.reachedOn === null);
  const reached = goals.filter((goal) => goal.progress.reachedOn !== null);
  const total = goals.reduce((sum, goal) => sum + goal.progress.savedCents, 0);

  return (
    <>
      <MoneyHeader user={user} />
      <MoneyColumn>
        <h1 className="font-display text-[40px] leading-[0.9] font-extrabold uppercase">
          Goals
        </h1>
        {goals.length > 0 ? (
          <p className="flex justify-between text-sm">
            <span className="text-muted-foreground">Put aside in total</span>
            <span className="font-bold">
              {total < 0 ? "−" : ""}
              {formatEurosRounded(total)}
            </span>
          </p>
        ) : (
          <p className="rounded-[20px] bg-surface p-4 text-sm text-muted-foreground">
            Name something you&rsquo;re saving for. On payday, Salary arrived
            suggests a share of your savings for each goal.
          </p>
        )}
        {open.map((goal) => (
          <GoalCard key={goal.id} goal={goal} />
        ))}
        <div className="flex gap-2">
          <AddGoalMoney
            goals={goals.map(({ id, name, color }) => ({ id, name, color }))}
          />
          <Link
            href="/money/goals/new"
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-button border border-track bg-surface font-semibold"
          >
            <Plus size={18} aria-hidden="true" />
            New goal
          </Link>
        </div>
        {reached.length > 0 ? (
          <section
            aria-labelledby="goals-reached"
            className="flex flex-col gap-2.5"
          >
            <MoneyLabel id="goals-reached">Reached</MoneyLabel>
            <ul className="flex flex-col divide-y divide-border rounded-[18px] bg-surface">
              {reached.map((goal) => (
                <li key={goal.id}>
                  <Link
                    href={`/money/goals/${goal.id}`}
                    className="flex min-h-13 items-center justify-between gap-3 px-4 py-2 text-sm"
                  >
                    <span className="truncate font-semibold">
                      {goal.name} · {formatEurosRounded(goal.targetCents)}
                    </span>
                    {goal.progress.reachedOn ? (
                      <span className="shrink-0 text-muted-foreground">
                        {formatMonthYear(goal.progress.reachedOn)}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Nothing moves between accounts: goals track what you put aside.
        </p>
      </MoneyColumn>
    </>
  );
}
