import "server-only";

import type { AppUser } from "@/lib/auth/session";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { fieldErrorsFrom, type FormState } from "@/lib/forms/fields";
import { createClient } from "@/lib/supabase/server";
import type { TablesUpdate } from "@/lib/supabase/database.types";

import { getLatestWeighIn } from "./queries";
import {
  aboutSchema,
  goalSchema,
  goalWeightError,
  type ProfileSection,
  readSection,
  targetSettingsSchema,
  trainingSchema,
  weightSchema,
} from "./schema";

export const SAVE_FAILED =
  "Couldn't save. Check your connection and try again.";

type ProfilePatch = TablesUpdate<"profiles">;

type Parsed =
  | { ok: true; patch: ProfilePatch; weightKg?: number }
  | { ok: false; state: FormState };

async function parseSection(
  user: AppUser,
  section: ProfileSection,
  values: Record<string, string | string[]>,
  withWeight: boolean,
): Promise<Parsed> {
  const fail = (fieldErrors: FormState["fieldErrors"]): Parsed => ({
    ok: false,
    state: { fieldErrors, values },
  });

  switch (section) {
    case "about": {
      const parsed = aboutSchema.safeParse(values);
      const weight = withWeight
        ? weightSchema.safeParse(values.weightKg)
        : null;
      if (!parsed.success || (weight && !weight.success)) {
        return fail({
          ...(parsed.success ? {} : fieldErrorsFrom(parsed.error)),
          ...(weight && !weight.success
            ? { weightKg: weight.error.issues[0]?.message }
            : {}),
        });
      }
      return {
        ok: true,
        patch: {
          sex: parsed.data.sex,
          birth_year: parsed.data.birthYear,
          height_cm: parsed.data.heightCm,
          activity_level: parsed.data.activityLevel,
        },
        weightKg: weight?.data,
      };
    }
    case "goal": {
      const parsed = goalSchema.safeParse(values);
      if (!parsed.success) return fail(fieldErrorsFrom(parsed.error));
      const latest = await getLatestWeighIn(
        user.id,
        todayInZone(user.timezone),
      );
      const mismatch = goalWeightError(
        parsed.data.goalDirection,
        parsed.data.goalWeightKg,
        latest?.weightKg ?? null,
      );
      if (mismatch) return fail({ goalWeightKg: mismatch });
      return {
        ok: true,
        patch: {
          goal_direction: parsed.data.goalDirection,
          goal_weight_kg: parsed.data.goalWeightKg,
          qualities: parsed.data.qualities,
          goal_context: parsed.data.goalContext,
        },
      };
    }
    case "training": {
      const parsed = trainingSchema.safeParse(values);
      if (!parsed.success) return fail(fieldErrorsFrom(parsed.error));
      return {
        ok: true,
        patch: {
          training_days: parsed.data.trainingDays,
          equipment: parsed.data.equipment,
          kettlebell_kg: parsed.data.kettlebellKg,
          also_do: parsed.data.alsoDo,
          injuries: parsed.data.injuries,
        },
      };
    }
    case "targets": {
      const parsed = targetSettingsSchema.safeParse(values);
      if (!parsed.success) return fail(fieldErrorsFrom(parsed.error));
      return {
        ok: true,
        patch: {
          deficit_kcal: parsed.data.deficitKcal,
          weigh_in_weekday: parsed.data.weighInWeekday,
        },
      };
    }
  }
}

/**
 * Validates one profile section from a form and saves it. Onboarding's "About" step
 * also logs today's weight as a weigh-in. Returns form state on failure, null on success.
 */
export async function saveProfileSection(
  user: AppUser,
  section: ProfileSection,
  formData: FormData,
  options: { withWeight: boolean },
): Promise<FormState | null> {
  const values = readSection(section, formData);
  const parsed = await parseSection(user, section, values, options.withWeight);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update(parsed.patch)
    .eq("user_id", user.id)
    .select("user_id");
  if (error) return { error: SAVE_FAILED, values };
  // The auth callback creates the row; never leave a user stuck without one.
  if (!data.length) {
    const { error: insertError } = await supabase
      .from("profiles")
      .insert({ user_id: user.id, ...parsed.patch });
    if (insertError) return { error: SAVE_FAILED, values };
  }

  if (parsed.weightKg !== undefined) {
    const { error: weighInError } = await supabase
      .from("weigh_ins")
      .upsert(
        { date: todayInZone(user.timezone), weight_kg: parsed.weightKg },
        { onConflict: "user_id,date" },
      );
    if (weighInError) return { error: SAVE_FAILED, values };
  }
  return null;
}
