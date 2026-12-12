"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import {
  planDateSchema,
  type PlanItemInput,
  planItemColumns,
  planItemInputSchema,
} from "@/lib/plan/schemas";
import { createClient } from "@/lib/supabase/server";

export type PlanActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const GONE = "That item was changed or deleted. Refresh and try again.";

const idSchema = z.uuid();

async function context() {
  const user = await requireAppUser();
  return { user, supabase: await createClient() };
}

function inputError(error: z.ZodError): PlanActionResult {
  return { ok: false, error: error.issues[0]?.message ?? "Check the details." };
}

/** A new item (25c SAVE). */
export async function createPlanItem(
  input: PlanItemInput,
): Promise<PlanActionResult> {
  const parsed = planItemInputSchema.safeParse(input);
  if (!parsed.success) return inputError(parsed.error);
  const { supabase } = await context();
  const { error } = await supabase
    .from("plan_items")
    .insert(planItemColumns(parsed.data));
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

/** Saves an item; for a repeating one this is "All days". */
export async function updatePlanItem(
  itemId: string,
  input: PlanItemInput,
): Promise<PlanActionResult> {
  const id = idSchema.safeParse(itemId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const parsed = planItemInputSchema.safeParse(input);
  if (!parsed.success) return inputError(parsed.error);
  const { user, supabase } = await context();
  const { data, error } = await supabase
    .from("plan_items")
    .update(planItemColumns(parsed.data))
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (error) return { ok: false, error: SAVE_FAILED };
  if (data.length === 0) return { ok: false, error: GONE };

  // No longer repeating: its skipped days would hide the one day it now has.
  if (parsed.data.repeatKind === "none") {
    const { error: marksError } = await supabase
      .from("plan_occurrences")
      .delete()
      .eq("item_id", id.data)
      .eq("user_id", user.id)
      .eq("state", "skipped");
    if (marksError) return { ok: false, error: SAVE_FAILED };
  }
  refresh();
  return { ok: true };
}

/**
 * "Only this day" for a repeating item: that day is skipped and a one-off copy with the
 * changes takes its place, in one transaction (plan_edit_one_day). The copy doesn't
 * repeat.
 */
export async function updatePlanDay(
  itemId: string,
  day: string,
  input: PlanItemInput,
): Promise<PlanActionResult> {
  const id = idSchema.safeParse(itemId);
  const date = planDateSchema.safeParse(day);
  if (!id.success || !date.success)
    return { ok: false, error: "Invalid request." };
  const parsed = planItemInputSchema.safeParse({
    ...input,
    repeatKind: "none",
  });
  if (!parsed.success) return inputError(parsed.error);
  const values = parsed.data;
  const { supabase } = await context();
  const { data, error } = await supabase.rpc("plan_edit_one_day", {
    p_item_id: id.data,
    p_day: date.data,
    p_title: values.title,
    p_color: values.color,
    p_date: values.date,
    p_all_day: values.allDay,
    p_note: values.note ?? undefined,
    p_start_time: values.startTime ?? undefined,
    p_end_time: values.endTime ?? undefined,
  });
  if (error) return { ok: false, error: SAVE_FAILED };
  if (data === null) return { ok: false, error: GONE };
  refresh();
  return { ok: true };
}

/** Deletes an item, every day of it (Undo: restorePlanItem). */
export async function deletePlanItem(
  itemId: string,
): Promise<PlanActionResult> {
  return setDeleted(itemId, new Date().toISOString());
}

export async function restorePlanItem(
  itemId: string,
): Promise<PlanActionResult> {
  return setDeleted(itemId, null);
}

async function setDeleted(
  itemId: string,
  deletedAt: string | null,
): Promise<PlanActionResult> {
  const id = idSchema.safeParse(itemId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();
  const { error } = await supabase
    .from("plan_items")
    .update({ deleted_at: deletedAt })
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

/**
 * Marks one day of an item done or skipped ("Only this day" delete), or clears that
 * mark (on = false: Undo). Clearing removes only the given mark, so an Undo of a done
 * tick never brings back a day deleted since.
 */
export async function setPlanDayState(
  itemId: string,
  day: string,
  state: "done" | "skipped",
  on: boolean,
): Promise<PlanActionResult> {
  const id = idSchema.safeParse(itemId);
  const date = planDateSchema.safeParse(day);
  const mark = z.enum(["done", "skipped"]).safeParse(state);
  if (!id.success || !date.success || !mark.success)
    return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();

  const { error } = on
    ? await markDay(supabase, id.data, date.data, mark.data)
    : await supabase
        .from("plan_occurrences")
        .delete()
        .eq("item_id", id.data)
        .eq("day", date.data)
        .eq("user_id", user.id)
        .eq("state", mark.data);
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

const UNIQUE_VIOLATION = "23505";

/** Inserts the day's mark, or changes the one already there (only `state` is updatable). */
async function markDay(
  supabase: Awaited<ReturnType<typeof createClient>>,
  itemId: string,
  day: string,
  state: "done" | "skipped",
) {
  const inserted = await supabase
    .from("plan_occurrences")
    .insert({ item_id: itemId, day, state });
  if (inserted.error?.code !== UNIQUE_VIOLATION) return inserted;
  const updated = await supabase
    .from("plan_occurrences")
    .update({ state })
    .eq("item_id", itemId)
    .eq("day", day)
    .select("item_id");
  if (updated.error) return updated;
  // Nothing changed: not the caller's item (RLS) or gone meanwhile.
  return updated.data.length === 0
    ? { error: { code: "PGRST116", message: "No row." } }
    : { error: null };
}
