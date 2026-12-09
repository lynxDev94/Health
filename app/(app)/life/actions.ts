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

/** Marks an open task done. Safe to retry: a done task stays as it is. */
export async function completeTask(taskId: string): Promise<ActionResult> {
  return setCompleted(taskId, true);
}

/** Undo for completeTask. */
export async function reopenTask(taskId: string): Promise<ActionResult> {
  return setCompleted(taskId, false);
}

async function setCompleted(
  taskId: string,
  done: boolean,
): Promise<ActionResult> {
  const id = taskIdSchema.safeParse(taskId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();

  const update = supabase
    .from("life_tasks")
    .update({ completed_at: done ? new Date().toISOString() : null })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null);
  const { error } = done
    ? await update.is("completed_at", null)
    : await update.not("completed_at", "is", null);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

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
