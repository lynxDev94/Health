import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";

import { checkAccess } from "@/lib/auth/allowlist";
import { createClient } from "@/lib/supabase/server";
import {
  ACCENTS,
  type Accent,
  COLOR_MODES,
  type ColorMode,
} from "@/lib/theme/accents";

const DEFAULT_TIMEZONE = "Europe/Vilnius";

const profileSchema = z.object({
  display_name: z.string().nullable().catch(null),
  theme: z.enum(ACCENTS).catch("ember"),
  color_mode: z.enum(COLOR_MODES).catch("dark"),
  timezone: z.string().min(1).catch(DEFAULT_TIMEZONE),
  onboarded_at: z.string().nullable().catch(null),
});

export const ONBOARDING_START = "/onboarding/about";

export type AppUser = {
  id: string;
  displayName: string | null;
  accent: Accent;
  colorMode: ColorMode;
  timezone: string;
  /** null until onboarding is finished */
  onboardedAt: string | null;
};

/**
 * Data access layer entry point for authenticated pages.
 * Verifies the session, re-checks the allowlist and returns a narrow user.
 * Redirects instead of returning when access is not granted, and sends users who
 * haven't finished onboarding there first.
 * Wrapped in React cache() so layout and page share one check per request.
 */
export const requireAppUser = cache(async (): Promise<AppUser> => {
  const user = await requireSignedInUser();
  if (!user.onboardedAt) redirect(ONBOARDING_START);
  return user;
});

/**
 * Like requireAppUser, without the onboarding redirect: for the onboarding screens and
 * their actions only.
 */
export const requireSignedInUser = cache(async (): Promise<AppUser> => {
  const supabase = await createClient();

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();
  const userId = claimsData?.claims.sub;
  if (claimsError || !userId) redirect("/login");

  // Independent reads: run in parallel. RLS also hides the profile if not allowed.
  const [access, { data: row }] = await Promise.all([
    checkAccess(supabase),
    supabase
      .from("profiles")
      .select("display_name, theme, color_mode, timezone, onboarded_at")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  // Server Components can't clear cookies; the route handler signs out.
  if (access === "denied") redirect("/auth/refused");
  // Fail closed without signing out: the error boundary shows a retry.
  if (access === "error")
    throw new Error("Could not verify access. Try again.");

  const profile = profileSchema.parse(row ?? {});
  return {
    id: userId,
    displayName: profile.display_name,
    accent: profile.theme,
    colorMode: profile.color_mode,
    timezone: profile.timezone,
    onboardedAt: profile.onboarded_at,
  };
});
