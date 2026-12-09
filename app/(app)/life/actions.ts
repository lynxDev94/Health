"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { TASK_TITLE_MAX } from "@/lib/life/constants";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

const taskIdSchema = z.uuid();
const titleSchema = z
  .string()
  .trim()
  .min(1, "Type something first.")
  .max(TASK_TITLE_MAX, `Keep it under ${TASK_TITLE_MAX} characters.`);

async function context() {
  const user = await requireAppUser();
  return { user, supabase: await createClient() };
}

export type CompleteResult =
  | {
      ok: true;
      /** false when the task was already done or is gone */
      changed: boolean;
    }
  | { ok: false; error: string };

/** Marks an open task done. Safe to retry: a done task stays as it is. */
export async function completeTask(taskId: string): Promise<CompleteResult> {
  const id = taskIdSchema.safeParse(taskId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();

  const { data, error } = await supabase
    .from("life_tasks")
    .update({ completed_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .is("completed_at", null)
    .select("id");
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true, changed: data.length > 0 };
}

/**
 * Undo for completeTask. If another open task took its top 3 rank meanwhile, it comes
 * back without the rank instead of failing.
 */
export async function reopenTask(taskId: string): Promise<ActionResult> {
  const id = taskIdSchema.safeParse(taskId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();

  const reopen = (fields: { top3_rank?: null; top3_date?: null }) =>
    supabase
      .from("life_tasks")
      .update({ completed_at: null, ...fields })
      .eq("id", id.data)
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .not("completed_at", "is", null);

  let { error } = await reopen({});
  if (error?.code === UNIQUE_VIOLATION) {
    ({ error } = await reopen({ top3_rank: null, top3_date: null }));
  }
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

const UNIQUE_VIOLATION = "23505";

/** Quick capture: a new item in the inbox. */
export async function captureTask(title: string): Promise<ActionResult> {
  const parsed = titleSchema.safeParse(title);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid." };
  }
  const { supabase } = await context();
  const { error } = await supabase
    .from("life_tasks")
    .insert({ title: parsed.data, list: "inbox" });
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}
