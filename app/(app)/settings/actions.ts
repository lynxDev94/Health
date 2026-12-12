"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { requireAppUser } from "@/lib/auth/session";
import {
  type AppearanceChange,
  appearanceSchema,
  dayStartHourSchema,
  spacePrefsSchema,
  timeZoneSchema,
} from "@/lib/profile/settings-schema";
import {
  encodeSpacePrefs,
  normalizeSpacePrefs,
  SPACE_COOKIE_MAX_AGE,
  SPACE_PREFS_COOKIE,
  type SpacePrefs,
} from "@/lib/spaces/spaces";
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

/**
 * Saves which spaces are on and where the app opens. A space turned off keeps its data;
 * its pages send the user to their home space (requireAppUser).
 */
export async function saveSpacePrefs(
  prefs: SpacePrefs,
): Promise<ActionOutcome> {
  const user = await requireAppUser();
  const parsed = spacePrefsSchema.safeParse(prefs);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Pick your spaces.",
    };
  const saved = normalizeSpacePrefs(parsed.data);

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ enabled_spaces: saved.enabled, start_space: saved.start })
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  await rememberSpacePrefs(saved);
  // The menus and navs of every screen follow the spaces that are on.
  revalidatePath("/", "layout");
  return { ok: true };
}

/** This device's copy for proxy.ts (opening the app at "/"). */
async function rememberSpacePrefs(prefs: SpacePrefs): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SPACE_PREFS_COOKIE, encodeSpacePrefs(prefs), {
    path: "/",
    maxAge: SPACE_COOKIE_MAX_AGE,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
