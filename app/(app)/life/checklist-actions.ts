"use server";

import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { CHECKLIST_MAX, CHECKLIST_TEXT_MAX } from "@/lib/life/constants";
import type { ChecklistItem } from "@/lib/life/queries";
import { createClient } from "@/lib/supabase/server";

// No refresh() here: the task sheet refreshes the page once when it closes, so ticking
// five items isn't five page renders.
type Result = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const CHECK_VIOLATION = "23514";

const idSchema = z.uuid();
const textSchema = z
  .string()
  .trim()
  .min(1, "Type something first.")
  .max(CHECKLIST_TEXT_MAX, `Keep it under ${CHECKLIST_TEXT_MAX} characters.`);

async function context() {
  const user = await requireAppUser();
  return { user, supabase: await createClient() };
}

/** Adds an item at the end of a task's checklist. */
export async function addChecklistItem(
  taskId: string,
  text: string,
): Promise<{ ok: true; item: ChecklistItem } | { ok: false; error: string }> {
  const task = idSchema.safeParse(taskId);
  const parsed = textSchema.safeParse(text);
  if (!task.success) return { ok: false, error: "Invalid request." };
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid." };
  const { user, supabase } = await context();

  const { data: last, error: readError } = await supabase
    .from("life_task_checklist")
    .select("position")
    .eq("user_id", user.id)
    .eq("task_id", task.data)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (readError) return { ok: false, error: SAVE_FAILED };

  // The composite foreign key refuses a task that isn't the user's.
  const { data, error } = await supabase
    .from("life_task_checklist")
    .insert({
      task_id: task.data,
      text: parsed.data,
      position: (last?.position ?? -1) + 1,
    })
    .select("id, text, done")
    .single();
  if (error?.code === CHECK_VIOLATION)
    return {
      ok: false,
      error: `A checklist holds up to ${CHECKLIST_MAX} items.`,
    };
  if (error) return { ok: false, error: SAVE_FAILED };

  return { ok: true, item: data };
}

/** Ticks or unticks an item. */
export async function setChecklistItemDone(
  itemId: string,
  done: boolean,
): Promise<Result> {
  return updateItem(itemId, { done: done === true });
}

/** Changes an item's text. */
export async function renameChecklistItem(
  itemId: string,
  text: string,
): Promise<Result> {
  const parsed = textSchema.safeParse(text);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid." };
  return updateItem(itemId, { text: parsed.data });
}

async function updateItem(
  itemId: string,
  values: { done?: boolean; text?: string },
): Promise<Result> {
  const id = idSchema.safeParse(itemId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();
  const { data, error } = await supabase
    .from("life_task_checklist")
    .update(values)
    .eq("id", id.data)
    .eq("user_id", user.id)
    .select("id");
  if (error || data.length === 0) return { ok: false, error: SAVE_FAILED };
  return { ok: true };
}

/** Removes an item. */
export async function deleteChecklistItem(itemId: string): Promise<Result> {
  const id = idSchema.safeParse(itemId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();
  const { error } = await supabase
    .from("life_task_checklist")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };
  return { ok: true };
}

/** Saves a task's checklist order (every item id, in the new order). */
export async function reorderChecklist(
  taskId: string,
  itemIds: string[],
): Promise<Result> {
  const task = idSchema.safeParse(taskId);
  const ids = z.array(idSchema).max(CHECKLIST_MAX).safeParse(itemIds);
  if (!task.success || !ids.success)
    return { ok: false, error: "Invalid request." };
  const { supabase } = await context();
  const { error } = await supabase.rpc("life_reorder_checklist", {
    p_task_id: task.data,
    p_item_ids: ids.data,
  });
  if (error) return { ok: false, error: SAVE_FAILED };
  return { ok: true };
}
