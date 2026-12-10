"use server";

import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { reviewWeekStart } from "@/lib/rules/gtd/review";
import { isReviewStep } from "@/lib/rules/gtd/review-steps";
import { createClient } from "@/lib/supabase/server";

export type ReviewStepResult =
  { ok: true; reviewDone: boolean } | { ok: false; error: string };

/**
 * Marks (or unmarks) a step of this week's review. The week comes from the user's today,
 * never from the client. The caller moves on or refreshes, so no refresh() here.
 */
export async function setReviewStep(
  step: string,
  done: boolean,
): Promise<ReviewStepResult> {
  if (!isReviewStep(step) || typeof done !== "boolean")
    return { ok: false, error: "Invalid request." };
  const user = await requireAppUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("life_review_set_step", {
    p_week_start: reviewWeekStart(userToday(user)),
    p_step: step,
    p_done: done,
  });
  if (error)
    return {
      ok: false,
      error: "Couldn't save. Check your connection and try again.",
    };
  return { ok: true, reviewDone: data === true };
}
