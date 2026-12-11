"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { formatEuros } from "@/lib/money/amount";
import { MAX_GOALS } from "@/lib/money/goals";
import {
  goalMoneySchema,
  goalSchema,
  newGoalSchema,
} from "@/lib/money/schemas";
import { rpcArgs } from "@/lib/supabase/rpc-args";
import { createClient } from "@/lib/supabase/server";

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const INVALID = "Invalid request.";
const NO_DATA_FOUND = "P0002";
/** money_create_goal: up to 20 live goals. */
const TOO_MANY_GOALS = "MG001";
const GOAL_GONE = "That goal was deleted.";

type ActionResult = { ok: true } | { ok: false; error: string };

export type GoalResult =
  { ok: true; goalId: string } | { ok: false; error: string; field?: string };

/** Goals show on Money's Home, the Goals tab and in Salary arrived. */
function refreshGoals() {
  revalidatePath("/money", "layout");
}

function fieldFailure(error: z.ZodError): {
  ok: false;
  error: string;
  field: string;
} {
  const issue = error.issues[0];
  return {
    ok: false,
    error: issue?.message ?? "Check the fields.",
    field: String(issue?.path[0] ?? ""),
  };
}

type GoalInput = {
  name: string;
  target: string;
  /** "2027-09", "" = no date */
  targetMonth: string;
  color: string;
  onPayday: boolean;
};

/** A date can't be a month already over. */
function monthInPast(targetMonth: string | null, today: string): boolean {
  return targetMonth !== null && targetMonth.slice(0, 7) < today.slice(0, 7);
}

/** New goal (24d), with what's already put aside for it. */
export async function createGoal(
  input: GoalInput & { alreadySaved: string },
): Promise<GoalResult> {
  const user = await requireAppUser();
  const parsed = newGoalSchema.safeParse(input);
  if (!parsed.success) return fieldFailure(parsed.error);
  const goal = parsed.data;
  const today = userToday(user);
  if (monthInPast(goal.targetMonth, today))
    return {
      ok: false,
      error: "Pick this month or a later one.",
      field: "targetMonth",
    };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "money_create_goal",
    rpcArgs<"money_create_goal", "p_target_month">({
      p_name: goal.name,
      p_target_cents: goal.target,
      p_target_month: goal.targetMonth,
      p_color: goal.color,
      p_on_payday: goal.onPayday,
      p_already_saved_cents: goal.alreadySaved,
      p_today: today,
    }),
  );
  if (error?.code === TOO_MANY_GOALS)
    return { ok: false, error: `You can have up to ${MAX_GOALS} goals.` };
  if (error || typeof data !== "string")
    return { ok: false, error: SAVE_FAILED };
  refreshGoals();
  return { ok: true, goalId: data };
}

/** Edit a goal: name, target, date, colour and the payday share. */
export async function updateGoal(
  goalId: string,
  input: GoalInput,
): Promise<GoalResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(goalId);
  if (!id.success) return { ok: false, error: INVALID };
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) return fieldFailure(parsed.error);
  const goal = parsed.data;

  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("money_goals")
    .select("target_month")
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (readError) return { ok: false, error: SAVE_FAILED };
  if (!current) return { ok: false, error: GOAL_GONE };
  // A date already past may stay as it was; a new one can't be.
  if (
    goal.targetMonth !== current.target_month &&
    monthInPast(goal.targetMonth, userToday(user))
  )
    return {
      ok: false,
      error: "Pick this month or a later one.",
      field: "targetMonth",
    };

  const { data, error } = await supabase
    .from("money_goals")
    .update({
      name: goal.name,
      target_cents: goal.target,
      target_month: goal.targetMonth,
      color: goal.color,
      on_payday: goal.onPayday,
    })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (error) return { ok: false, error: SAVE_FAILED };
  if (!data.length) return { ok: false, error: GOAL_GONE };
  refreshGoals();
  return { ok: true, goalId: id.data };
}

/** Delete a goal (soft): its money stays recorded, so Undo brings it back whole. */
export async function deleteGoal(goalId: string): Promise<ActionResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(goalId);
  if (!id.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_goals")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (error) return { ok: false, error: SAVE_FAILED };
  if (!data.length)
    return { ok: false, error: "That goal was already deleted." };
  refreshGoals();
  return { ok: true };
}

/** Undo of deleteGoal, while there's room for it. */
export async function restoreGoal(goalId: string): Promise<ActionResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(goalId);
  if (!id.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  // The database keeps the 20-goal cap on Undo too (MG001).
  const { data, error } = await supabase
    .from("money_goals")
    .update({ deleted_at: null })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .not("deleted_at", "is", null)
    .select("id");
  if (error?.code === TOO_MANY_GOALS)
    return { ok: false, error: `You can have up to ${MAX_GOALS} goals.` };
  if (error || !data.length) return { ok: false, error: SAVE_FAILED };
  refreshGoals();
  refresh();
  return { ok: true };
}

export type GoalMoneyResult =
  | { ok: true; entryId: string; amountCents: number }
  | { ok: false; error: string; field?: string };

/** "Add money" (24c): put aside for a goal today, or take some out. */
export async function addGoalMoney(input: {
  goalId: string;
  amount: string;
  direction: "add" | "take";
}): Promise<GoalMoneyResult> {
  const user = await requireAppUser();
  const parsed = goalMoneySchema.safeParse(input);
  if (!parsed.success) return fieldFailure(parsed.error);
  const { goalId, amount, direction } = parsed.data;
  const amountCents = direction === "take" ? -amount : amount;
  const supabase = await createClient();
  if (direction === "take") {
    // Take out at most what's in the goal.
    const { data: entries, error: readError } = await supabase
      .from("money_goal_entries")
      .select("amount_cents")
      .eq("goal_id", goalId)
      .eq("user_id", user.id);
    if (readError) return { ok: false, error: SAVE_FAILED };
    const saved = entries.reduce((sum, entry) => sum + entry.amount_cents, 0);
    if (amount > saved)
      return {
        ok: false,
        error: `There's ${saved > 0 ? formatEuros(saved) : "nothing"} in this goal.`,
        field: "amount",
      };
  }
  const { data, error } = await supabase
    .from("money_goal_entries")
    .insert({
      goal_id: goalId,
      amount_cents: amountCents,
      occurred_on: userToday(user),
    })
    .select("id")
    .single();
  if (error?.code === NO_DATA_FOUND) return { ok: false, error: GOAL_GONE };
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshGoals();
  return { ok: true, entryId: data.id, amountCents };
}

/** Undo of "Add money" (a payday's share changes with its salary instead). */
export async function removeGoalMoney(entryId: string): Promise<ActionResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(entryId);
  if (!id.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_goal_entries")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("period_id", null)
    .select("id");
  if (error || !data.length) return { ok: false, error: SAVE_FAILED };
  refreshGoals();
  refresh();
  return { ok: true };
}
