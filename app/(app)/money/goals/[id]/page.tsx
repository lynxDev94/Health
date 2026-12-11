import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { GoalBar } from "@/components/money/goal-card";
import { GoalForm } from "@/components/money/goal-form";
import {
  FlowHeader,
  MoneyColumn,
  MoneyLabel,
} from "@/components/money/money-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { amountInputValue, formatEuros } from "@/lib/money/amount";
import { formatShortDate } from "@/lib/money/format";
import { getMoneyGoals } from "@/lib/money/goal-queries";
import { withProgress } from "@/lib/money/goal-view";

export const metadata: Metadata = { title: "Goal · Money" };

/** How many of a goal's latest entries the edit screen lists. */
const ENTRIES_SHOWN = 24;

/** A goal: edit or delete it, and what went in (newest first). */
export default async function GoalPage({
  params,
}: PageProps<"/money/goals/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireAppUser();
  const today = userToday(user);
  const goal = withProgress(await getMoneyGoals(user.id), today).find(
    (item) => item.id === id,
  );
  if (!goal) notFound();
  const entries = goal.entries.slice(-ENTRIES_SHOWN).reverse();

  return (
    <MoneyColumn>
      <FlowHeader title={goal.name} closeHref="/money/goals" />
      <div className="flex flex-col gap-2 rounded-[20px] bg-surface px-4 py-3.5">
        <p className="text-sm text-muted-foreground">
          {goal.progress.savedCents < 0 ? "−" : ""}
          {formatEuros(goal.progress.savedCents)} of{" "}
          {formatEuros(goal.targetCents)} · {goal.progress.percent}%
        </p>
        <GoalBar goal={goal} />
      </div>
      <GoalForm
        goalId={goal.id}
        savedCents={goal.progress.savedCents}
        today={today}
        initial={{
          name: goal.name,
          target: amountInputValue(goal.targetCents),
          targetMonth: goal.targetMonth?.slice(0, 7) ?? "",
          color: goal.color,
          onPayday: goal.onPayday,
        }}
      />
      {entries.length > 0 ? (
        <section
          aria-labelledby="goal-entries"
          className="flex flex-col gap-2.5"
        >
          <MoneyLabel id="goal-entries">Put aside</MoneyLabel>
          <ul className="flex flex-col divide-y divide-border rounded-[18px] bg-surface">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-sm"
              >
                <span className="text-muted-foreground">
                  {formatShortDate(entry.occurredOn)} ·{" "}
                  {entry.periodId ? "payday" : "by hand"}
                </span>
                <span className="font-semibold">
                  {entry.amountCents < 0 ? "−" : "+"}
                  {formatEuros(entry.amountCents)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </MoneyColumn>
  );
}
