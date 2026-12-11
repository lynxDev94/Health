"use server";

import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import type { IsoDate } from "@/lib/dates/iso-date";
import { getDayTotals } from "@/lib/food/queries";
import { formatNumber } from "@/lib/format";
import { getOpenLifeTasks } from "@/lib/life/queries";
import { formatItemTime, itemCount } from "@/lib/plan/format";
import { getPlanOccurrences } from "@/lib/plan/queries";
import { formatEurosRounded, formatLeft } from "@/lib/money/amount";
import { getMoneyOverview } from "@/lib/money/overview";
import { getUserTargets } from "@/lib/profile/targets";
import { effectiveList } from "@/lib/rules/gtd/effective-list";
import { focusView } from "@/lib/rules/gtd/focus";
import { remaining } from "@/lib/rules/progress";
import { createClient } from "@/lib/supabase/server";
import { SESSION_LABELS, SESSION_TYPES } from "@/lib/workouts/constants";

import { SPACE_IDS, type SpaceId } from "./spaces";

/**
 * The space menu's summary lines, loaded when the menu opens (not on every page): one
 * line per space, or null where a summary couldn't be read.
 */
export async function loadSpaceSummaries(): Promise<
  Record<SpaceId, string | null>
> {
  const user = await requireAppUser();
  const today = userToday(user);
  const loaders: Record<SpaceId, () => Promise<string>> = {
    health: () => healthSummary(user.id, today),
    life: () => lifeSummary(user.id, today),
    money: () => moneySummary(user.id, today),
    plan: () => planSummary(user.id, today),
  };
  // Only the spaces in the menu: a space that is off costs no queries.
  const load = async (id: SpaceId) =>
    user.spaces.enabled.includes(id) ? loaders[id]().catch(() => null) : null;
  const [health, life, money, plan] = await Promise.all(SPACE_IDS.map(load));
  return {
    health: health ?? null,
    life: life ?? null,
    money: money ?? null,
    plan: plan ?? null,
  };
}

/** "1,139 kcal left · gym today" */
async function healthSummary(userId: string, today: IsoDate): Promise<string> {
  const [{ targets }, eaten, session] = await Promise.all([
    getUserTargets(userId, today),
    getDayTotals(userId, today),
    plannedTypeOn(userId, today),
  ]);
  const kcal = Math.round(eaten.kcal);
  const food = targets
    ? `${formatNumber(remaining(kcal, targets.kcal))} kcal left`
    : `${formatNumber(kcal)} kcal eaten`;
  return `${food} · ${session ? `${SESSION_LABELS[session].toLowerCase()} today` : "rest day"}`;
}

const plannedRowSchema = z
  .object({ type: z.enum(SESSION_TYPES).nullable() })
  .nullable();

/**
 * Today's planned session type, read only: unlike the planning loader it never creates
 * the week's plan, so opening the menu doesn't write Health data.
 */
async function plannedTypeOn(userId: string, today: IsoDate) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("planned_sessions")
    .select("type")
    .eq("user_id", userId)
    .eq("date", today)
    .eq("status", "planned")
    .maybeSingle();
  if (error) throw new Error("Could not load today's plan.");
  return plannedRowSchema.parse(data)?.type ?? null;
}

/** "5 in focus · 4 in inbox" */
async function lifeSummary(userId: string, today: IsoDate): Promise<string> {
  const tasks = await getOpenLifeTasks(userId);
  const view = focusView(tasks, today);
  const inFocus = view.top3.length + view.also.length;
  const inbox = tasks.filter(
    (task) => effectiveList(task, today) === "inbox",
  ).length;
  return `${inFocus} in focus · ${inbox} in inbox`;
}

/** "€1,240 left · ~€52 a day" */
async function moneySummary(userId: string, today: IsoDate): Promise<string> {
  const overview = await getMoneyOverview(userId, today);
  if (!overview) return "Set up your budget";
  const current = overview.current;
  if (!current) return "Log your salary to start";
  if (current.left < 0) return `${formatLeft(current.left)} over`;
  const perDay =
    current.safePerDay === null
      ? ""
      : ` · ~${formatEurosRounded(current.safePerDay)} a day`;
  return `${formatLeft(current.left)} left${perDay}`;
}

/** "3 items today · next Yoga 10:00" */
async function planSummary(userId: string, today: IsoDate): Promise<string> {
  const todays = await getPlanOccurrences(userId, today, today);
  if (todays.length === 0) return "Nothing today";
  const next = todays.find((occurrence) => !occurrence.done);
  const count = `${itemCount(todays.length)} today`;
  return next
    ? `${count} · next ${next.item.title} ${formatItemTime(next.item)}`
    : `${count} · all done`;
}
