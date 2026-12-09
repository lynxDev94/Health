"use server";

import { revalidatePath } from "next/cache";

import { requireAppUser } from "@/lib/auth/session";
import {
  type AppearanceChange,
  appearanceSchema,
  dayStartHourSchema,
  timeZoneSchema,
} from "@/lib/profile/settings-schema";
import { createClient } from "@/lib/supabase/server";
import type { ActionOutcome } from "@/lib/workouts/call-action";

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

/** Saves one accent or colour-mode tap to the profile (it follows the user to every device). */
export async function saveAppearance(
  change: AppearanceChange,
): Promise<ActionOutcome> {
  const user = await requireAppUser();
  const parsed = appearanceSchema.safeParse(change);
  if (!parsed.success) return { ok: false, error: "Pick a theme option." };

  const update =
    "accent" in parsed.data
      ? { theme: parsed.data.accent }
      : { color_mode: parsed.data.colorMode };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update(update)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  // The accent is applied by the app layout, so every screen re-renders with it.
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Saves the time zone that decides the user's "today". */
export async function saveTimeZone(timeZone: string): Promise<ActionOutcome> {
  const user = await requireAppUser();
  const parsed = timeZoneSchema.safeParse(timeZone);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Pick a time zone.",
    };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ timezone: parsed.data })
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Saves the hour the user's day starts (before it, things count for the day before). */
export async function saveDayStartHour(hour: number): Promise<ActionOutcome> {
  const user = await requireAppUser();
  const parsed = dayStartHourSchema.safeParse(hour);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Pick a time.",
    };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ day_start_hour: parsed.data })
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  return { ok: true };
}
