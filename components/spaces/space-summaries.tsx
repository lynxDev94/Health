import { type ReactNode, Suspense } from "react";

import type { IsoDate } from "@/lib/dates/iso-date";
import { getDayTotals } from "@/lib/food/queries";
import { formatNumber } from "@/lib/format";
import { getOpenLifeTasks } from "@/lib/life/queries";
import { getTodayWeek } from "@/lib/planning/today";
import { getUserTargets } from "@/lib/profile/targets";
import { effectiveList } from "@/lib/rules/gtd/effective-list";
import { focusView } from "@/lib/rules/gtd/focus";
import { remaining } from "@/lib/rules/progress";
import type { SpaceId } from "@/lib/spaces/spaces";
import { SESSION_LABELS } from "@/lib/workouts/constants";

type SummaryProps = { userId: string; today: IsoDate };

/** "1,139 kcal left · gym today". Today already loads all of this (React cache). */
async function HealthSummary({ userId, today }: SummaryProps) {
  const [{ targets }, eaten, week] = await Promise.all([
    getUserTargets(userId, today),
    getDayTotals(userId, today),
    getTodayWeek(today),
  ]);
  const kcal = Math.round(eaten.kcal);
  const food = targets
    ? `${formatNumber(remaining(kcal, targets.kcal))} kcal left`
    : `${formatNumber(kcal)} kcal eaten`;
  const planned = week.planned.find((row) => row.date === today);
  const session = planned?.type
    ? `${SESSION_LABELS[planned.type].toLowerCase()} today`
    : "rest day";
  return `${food} · ${session}`;
}

/** "5 in focus · 4 in inbox" */
async function LifeSummary({ userId, today }: SummaryProps) {
  const tasks = await getOpenLifeTasks(userId);
  const view = focusView(tasks, today);
  const inFocus = view.top3.length + view.also.length;
  const inbox = tasks.filter(
    (task) => effectiveList(task, today) === "inbox",
  ).length;
  return `${inFocus} in focus · ${inbox} in inbox`;
}

/** The space menu's summary lines; each streams in on its own. */
export function spaceSummaries(
  props: SummaryProps,
): Record<SpaceId, ReactNode> {
  return {
    health: (
      <Suspense fallback={null}>
        <HealthSummary {...props} />
      </Suspense>
    ),
    life: (
      <Suspense fallback={null}>
        <LifeSummary {...props} />
      </Suspense>
    ),
  };
}
