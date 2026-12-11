import Link from "next/link";

import { formatEurosRounded } from "@/lib/money/amount";
import { formatMonthLong, formatShortDate } from "@/lib/money/format";
import type { GoalWithProgress } from "@/lib/money/goal-view";
import type { NetWorth } from "@/lib/rules/money/goals";

import { GoalBar } from "./goal-card";
import { MoneyLabel } from "./money-label";

/** Home shows the open goals, up to this many. */
const HOME_GOALS = 3;

function CardHeader({
  id,
  title,
  href,
  link,
}: {
  id: string;
  title: string;
  href: string;
  link: string;
}) {
  return (
    <div className="mt-1.5 flex items-center justify-between">
      <MoneyLabel id={id}>{title}</MoneyLabel>
      <Link
        href={href}
        className="flex h-11 items-center text-[13px] font-semibold text-primary-text"
      >
        {link}
      </Link>
    </div>
  );
}

/** Home's Goals card (22a): each open goal, saved of target. */
export function HomeGoalsCard({
  goals,
}: {
  goals: readonly GoalWithProgress[];
}) {
  const open = goals
    .filter((goal) => goal.progress.reachedOn === null)
    .slice(0, HOME_GOALS);
  return (
    <section aria-labelledby="money-goals" className="flex flex-col gap-2.5">
      <CardHeader
        id="money-goals"
        title="Goals"
        href="/money/goals"
        link="All goals"
      />
      {open.length === 0 ? (
        <Link
          href={goals.length === 0 ? "/money/goals/new" : "/money/goals"}
          className="rounded-[18px] bg-surface px-4 py-3.5 text-sm text-muted-foreground"
        >
          {goals.length === 0
            ? "Add a goal: payday suggests a share of your savings for it."
            : "Every goal is reached. Add the next one."}
        </Link>
      ) : (
        <div className="flex flex-col gap-3 rounded-[18px] bg-surface px-4 py-3.5">
          {open.map((goal) => (
            <div key={goal.id} className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-3 text-sm">
                <span className="truncate font-semibold">{goal.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {goal.progress.savedCents < 0 ? "−" : ""}
                  {formatEurosRounded(goal.progress.savedCents)} /{" "}
                  {formatEurosRounded(goal.targetCents)}
                </span>
              </div>
              <GoalBar goal={goal} thin />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Home's Net worth card (22a): the accounts' total and its change in a month. */
export function NetWorthCard({
  worth,
  hasAccounts,
}: {
  worth: NetWorth;
  hasAccounts: boolean;
}) {
  const { totalCents, updatedOn, change } = worth;
  return (
    <section aria-labelledby="money-worth" className="flex flex-col gap-2.5">
      <CardHeader
        id="money-worth"
        title="Net worth"
        href="/money/accounts"
        link="Accounts"
      />
      {!hasAccounts || updatedOn === null ? (
        <Link
          href="/money/accounts"
          className="rounded-[18px] bg-surface px-4 py-3.5 text-sm text-muted-foreground"
        >
          Add your accounts&rsquo; balances to see what you have in total.
        </Link>
      ) : (
        <div className="flex flex-col gap-1 rounded-[18px] bg-surface px-4 py-3.5">
          <p className="flex items-baseline gap-2.5">
            <span className="font-display text-[34px] leading-none font-extrabold">
              {totalCents < 0 ? "−" : ""}
              {formatEurosRounded(totalCents)}
            </span>
            {change && change.cents !== 0 ? (
              <span className="text-sm font-semibold text-muted-foreground">
                <span aria-hidden="true">{change.cents > 0 ? "▲" : "▼"}</span>{" "}
                <span className="sr-only">
                  {change.cents > 0 ? "up" : "down"}
                </span>
                {formatEurosRounded(change.cents)} since{" "}
                {formatMonthLong(change.since)}
              </span>
            ) : null}
          </p>
          <span className="text-xs text-muted-foreground">
            Balances you update. Updated {formatShortDate(updatedOn)}.
          </span>
        </div>
      )}
    </section>
  );
}
