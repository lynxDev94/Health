"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { getBodyOverview } from "@/lib/body/overview";
import { isoDateSchema } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";
import { todayInZone } from "@/lib/dates/today-in-zone";
import type { FormState } from "@/lib/forms/fields";
import {
  PROFILE_SECTIONS,
  type ProfileSection,
  weightSchema,
} from "@/lib/profile/schema";
import { SAVE_FAILED, saveProfileSection } from "@/lib/profile/save-section";
import { createClient } from "@/lib/supabase/server";
import type { ActionOutcome } from "@/lib/workouts/call-action";

/** How far back a weigh-in can be added. */
const WEIGH_IN_BACKFILL_DAYS = 365;

export async function saveProfileEdit(
  section: ProfileSection,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireAppUser();
  const parsed = z.enum(PROFILE_SECTIONS).safeParse(section);
  if (!parsed.success) return { error: "Unknown section." };

  const failed = await saveProfileSection(user, parsed.data, formData, {
    withWeight: false,
  });
  if (failed) return failed;
  revalidatePath("/", "layout");
  redirect("/body");
}

const weighInSchema = z.object({
  date: isoDateSchema,
  weightKg: weightSchema,
  waistCm: z
    .preprocess(
      (value) => (value === "" || value === null ? undefined : value),
      z.coerce
        .number()
        .min(40, "Enter your waist in cm.")
        .max(200, "Enter your waist in cm.")
        .optional(),
    )
    .transform((cm) => (cm === undefined ? null : Math.round(cm * 10) / 10)),
});

/** Logs (or corrects) the weigh-in for a day: one per day, the latest wins. */
export async function logWeighIn(input: {
  date: string;
  weightKg: string;
  waistCm: string;
}): Promise<ActionOutcome> {
  const user = await requireAppUser();
  const today = todayInZone(user.timezone);
  const parsed = weighInSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the weight.",
    };
  const { date, weightKg, waistCm } = parsed.data;
  if (date > today || date < addDays(today, -WEIGH_IN_BACKFILL_DAYS))
    return {
      ok: false,
      error: "Pick a day in the last year, not in the future.",
    };

  const supabase = await createClient();
  const { error } = await supabase
    .from("weigh_ins")
    .upsert(
      { date, weight_kg: weightKg, waist_cm: waistCm },
      { onConflict: "user_id,date" },
    );
  if (error) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteWeighIn(id: string): Promise<ActionOutcome> {
  const user = await requireAppUser();
  const weighInId = z.uuid().safeParse(id);
  if (!weighInId.success) return { ok: false, error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("weigh_ins")
    .delete()
    .eq("id", weighInId.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

/**
 * Accepts or declines the 4-week check-in. The change is recomputed here from the
 * weigh-ins (never taken from the client), so only the suggestion shown can be applied.
 */
export async function answerCheckin(accepted: boolean): Promise<ActionOutcome> {
  const user = await requireAppUser();
  if (typeof accepted !== "boolean")
    return { ok: false, error: "Invalid request." };
  const today = todayInZone(user.timezone);
  const { checkin } = await getBodyOverview(user.id, today);
  if (!checkin) return { ok: false, error: "No check-in is due." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_target_checkin", {
    p_date: today,
    p_kind: checkin.kind,
    p_delta: checkin.deltaKcal,
    p_accepted: accepted,
  });
  if (error)
    return {
      ok: false,
      error:
        error.code === "23514"
          ? "Your target has already been adjusted as far as it goes."
          : error.code === "23505"
            ? "This check-in is already answered."
            : SAVE_FAILED,
    };

  revalidatePath("/", "layout");
  return { ok: true };
}
