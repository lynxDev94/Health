"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { reviewWeekStart } from "@/lib/rules/gtd/review";
import { isReviewStep, type ReviewStep } from "@/lib/rules/gtd/review-steps";
import { createClient } from "@/lib/supabase/server";

export type ReviewStepResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

/** Marks (or unmarks) a step of this review week; the week comes from the user's today. */
async function saveStep(step: ReviewStep, done: boolean): Promise<boolean> {
  const user = await requireAppUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("life_review_set_step", {
    p_week_start: reviewWeekStart(userToday(user)),
    p_step: step,
    p_done: done,
  });
  return !error;
}

/** The step bar's "Mark step done": saves, then back to the review in the same response. */
export async function markReviewStepDone(
  step: string,
): Promise<ReviewStepResult> {
  if (!isReviewStep(step)) return { ok: false, error: "Invalid request." };
  if (!(await saveStep(step, true))) return { ok: false, error: SAVE_FAILED };
  redirect("/life/review");
}

/** On the review page (Finish and its Undo): saves and re-renders the page. */
export async function setReviewStep(
  step: string,
  done: boolean,
): Promise<ReviewStepResult> {
  if (!isReviewStep(step) || typeof done !== "boolean")
    return { ok: false, error: "Invalid request." };
  if (!(await saveStep(step, done))) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}
