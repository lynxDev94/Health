"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireSignedInUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { fieldErrorsFrom, type FormState } from "@/lib/forms/fields";
import { DEFAULT_PROGRAM_NAME } from "@/lib/planning/constants";
import {
  firstIncompleteStep,
  onboardingReturnPath,
  stepPath,
} from "@/lib/profile/onboarding";
import { getGoalProfile, getLatestWeighIn } from "@/lib/profile/queries";
import { lookSchema, readSection } from "@/lib/profile/schema";
import { SAVE_FAILED, saveProfileSection } from "@/lib/profile/save-section";
import { targetsFromTrainingDays } from "@/lib/rules/planning/targets-from-days";
import { createClient } from "@/lib/supabase/server";

const STEP_ORDER = ["about", "goal", "training"] as const;
const stepSchema = z.enum(STEP_ORDER);
const NEXT_STEP = {
  about: "goal",
  goal: "training",
  training: "look",
} as const;

/**
 * Where a re-entered onboarding (the user is already onboarded) goes back to; null on
 * first-time onboarding, which has no Close or Save.
 */
function returnPathFor(
  user: { onboardedAt: string | null },
  formData: FormData,
): string | null {
  return user.onboardedAt ? onboardingReturnPath(formData.get("from")) : null;
}

/**
 * Saves one onboarding step. "Continue" moves to the next step; when re-entered from
 * Settings, "Save" (intent=save) goes straight back instead. Nothing is lost on redo.
 */
export async function saveOnboardingStep(
  step: (typeof STEP_ORDER)[number],
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireSignedInUser();
  const parsedStep = stepSchema.safeParse(step);
  if (!parsedStep.success) return { error: "Unknown step." };

  const failed = await saveProfileSection(user, parsedStep.data, formData, {
    withWeight: parsedStep.data === "about",
  });
  if (failed) return failed;

  const returnTo = returnPathFor(user, formData);
  // A redo can be closed after any step, so the pages it returns to must be fresh.
  if (returnTo) revalidatePath("/", "layout");
  if (returnTo && formData.get("intent") === "save") redirect(returnTo);
  redirect(stepPath(NEXT_STEP[parsedStep.data], returnTo));
}

/**
 * The last step: saves the look, checks every answer is there, creates "My plan" from
 * the training days when the user has no program yet, and marks onboarding done.
 */
export async function finishOnboarding(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireSignedInUser();
  const values = readSection("look", formData);
  const parsed = lookSchema.safeParse(values);
  if (!parsed.success)
    return { fieldErrors: fieldErrorsFrom(parsed.error), values };

  const today = userToday(user);
  const [profile, latest] = await Promise.all([
    getGoalProfile(user.id),
    getLatestWeighIn(user.id, today),
  ]);
  const missing = firstIncompleteStep(profile, latest !== null);
  if (missing) redirect(stepPath(missing, returnPathFor(user, formData)));

  // The plan first: once onboarded_at is set, the gate no longer brings the user back.
  if (profile.trainingDays !== null) {
    const seeded = await seedFirstProgram(profile.trainingDays);
    if (!seeded) return { error: SAVE_FAILED, values };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      theme: parsed.data.accent,
      color_mode: parsed.data.colorMode,
      onboarded_at: profile.onboardedAt ?? new Date().toISOString(),
    })
    .eq("user_id", user.id);
  if (error) return { error: SAVE_FAILED, values };

  revalidatePath("/", "layout");
  // A redo (or a Save on this step) returns to where it started; first time, Today.
  redirect(returnPathFor(user, formData) ?? "/");
}

/** Creates "My plan" with targets from the training days, only if there is no program. */
async function seedFirstProgram(trainingDays: number): Promise<boolean> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("programs")
    .select("id", { count: "exact", head: true });
  if (error) return false;
  if (count) return true;

  const { data: program, error: insertError } = await supabase
    .from("programs")
    .insert({ name: DEFAULT_PROGRAM_NAME, is_active: true })
    .select("id")
    .single();
  // A parallel request created one first: keep that one.
  if (insertError?.code === "23505") return true;
  if (insertError || !program) return false;

  const targets = targetsFromTrainingDays(trainingDays);
  const { error: targetsError } = await supabase.from("weekly_targets").insert({
    program_id: program.id,
    strength_sessions: targets.strength,
    conditioning_sessions: targets.conditioning,
    mobility_sessions: targets.mobility,
    load_target: targets.load,
    push_target: targets.families.push,
    pull_target: targets.families.pull,
    squat_target: targets.families.squat,
    hinge_target: targets.families.hinge,
  });
  return !targetsError;
}
