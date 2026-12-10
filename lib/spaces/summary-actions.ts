"use server";

import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import type { IsoDate } from "@/lib/dates/iso-date";
import { getDayTotals } from "@/lib/food/queries";
import { formatNumber } from "@/lib/format";
import { getOpenLifeTasks } from "@/lib/life/queries";
import { formatEurosRounded, formatLeft } from "@/lib/money/amount";
import { getMoneyOverview } from "@/lib/money/overview";
import { getUserTargets } from "@/lib/profile/targets";
import { effectiveList } from "@/lib/rules/gtd/effective-list";
import { focusView } from "@/lib/rules/gtd/focus";
import { remaining } from "@/lib/rules/progress";
import { createClient } from "@/lib/supabase/server";
import { SESSION_LABELS, SESSION_TYPES } from "@/lib/workouts/constants";

import type { SpaceId } from "./spaces";

/**
 * The space menu's summary lines, loaded when the menu opens (not on every page): one
 * line per space, or null where a summary couldn't be read.
 */
export async function loadSpaceSummaries(): Promise<
  Record<SpaceId, string | null>
> {
  const user = await requireAppUser();
  const today = userToday(user);
  const [health, life, money] = await Promise.allSettled([
    healthSummary(user.id, today),
    lifeSummary(user.id, today),
    moneySummary(user.id, today),
  ]);
  return {
    health: health.status === "fulfilled" ? health.value : null,
    life: life.status === "fulfilled" ? life.value : null,
    money: money.status === "fulfilled" ? money.value : null,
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
