import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { formatEurosRounded } from "@/lib/money/amount";
import { type GoalWithProgress, lastPaydayCents } from "@/lib/money/goal-view";
import { formatMonthYear } from "@/lib/money/goals";

/** A goal's bar in its own colour (the colour is the user's data). */
export function GoalBar({
  goal,
  thin = false,
}: {
  goal: GoalWithProgress;
  thin?: boolean;
}) {
  return (
    <div
      role="progressbar"
      aria-label={`${goal.name} saved`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={goal.progress.percent}
      className={
        thin ? "h-1.5 rounded-full bg-track" : "h-2.5 rounded-full bg-track"
      }
    >
      <div
        className="h-full rounded-full"
        style={{
          width: `${goal.progress.percent}%`,
          backgroundColor: goal.color,
        }}
      />
    </div>
  );
}

/** "No date · gets €250 of each payday", "By Sep 2027 · €145/month to make it · on track" */
function goalPlan(
  goal: GoalWithProgress,
  lastPaydayCents: number | null,
): string {
  const { monthlyNeedCents, onTrack } = goal.progress;
  if (goal.targetMonth === null)
    return lastPaydayCents
      ? `No date · gets ${formatEurosRounded(lastPaydayCents)} of each payday`
      : goal.onPayday
        ? "No date · shares the savings on payday"
        : "No date";
  return [
    `By ${formatMonthYear(goal.targetMonth)}`,
    monthlyNeedCents
      ? `${formatEurosRounded(monthlyNeedCents)}/month to make it`
      : null,
    onTrack === null ? null : onTrack ? "on track" : "behind",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A goal on the Goals tab (24c): saved of target, its bar and its plan. */
export function GoalCard({ goal }: { goal: GoalWithProgress }) {
  const { savedCents, percent } = goal.progress;
  return (
    <Link
      href={`/money/goals/${goal.id}`}
      className="flex flex-col gap-2.5 rounded-[20px] bg-surface px-4 py-3.5"
    >
      <span className="flex items-center justify-between">
        <span className="flex min-w-0 items-center gap-2 text-base font-bold">
          <span
            aria-hidden="true"
            style={{ backgroundColor: goal.color }}
            className="size-2.5 shrink-0 rounded-full"
          />
          <span className="truncate">{goal.name}</span>
        </span>
        <ChevronRight
          size={16}
          aria-hidden="true"
          className="shrink-0 text-muted-foreground"
        />
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className="font-display text-[32px] leading-none font-extrabold">
          {savedCents < 0 ? "−" : ""}
          {formatEurosRounded(savedCents)}
        </span>
        <span className="text-sm text-muted-foreground">
          of {formatEurosRounded(goal.targetCents)} · {percent}%
        </span>
      </span>
      <GoalBar goal={goal} />
      <span className="text-xs text-muted-foreground">
        {goalPlan(goal, lastPaydayCents(goal))}
      </span>
    </Link>
  );
}
