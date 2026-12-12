import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";

import { checkAccess } from "@/lib/auth/allowlist";
import { APP_PATH_HEADER } from "@/lib/auth/app-path";
import { safeTimeZone } from "@/lib/dates/time-zone";
import {
  DEFAULT_DAY_START_HOUR,
  MAX_DAY_START_HOUR,
} from "@/lib/rules/dates/day-start-hours";
import {
  normalizeSpacePrefs,
  offSpaceRedirect,
  SPACE_COOKIE,
  type SpacePrefs,
} from "@/lib/spaces/spaces";
import { createClient } from "@/lib/supabase/server";
import {
  ACCENTS,
  type Accent,
  COLOR_MODES,
  type ColorMode,
} from "@/lib/theme/accents";

const profileSchema = z.object({
  display_name: z.string().nullable().catch(null),
  theme: z.enum(ACCENTS).catch("ember"),
  color_mode: z.enum(COLOR_MODES).catch("dark"),
  // Always a zone Intl knows (UTC otherwise), so a bad stored value can't break a page.
  timezone: z.string().nullable().catch(null).transform(safeTimeZone),
  day_start_hour: z
    .number()
    .int()
    .min(0)
    .max(MAX_DAY_START_HOUR)
    .catch(DEFAULT_DAY_START_HOUR),
  onboarded_at: z.string().nullable().catch(null),
  created_at: z.string().nullable().catch(null),
  enabled_spaces: z.array(z.string()).nullable().catch(null),
  start_space: z.string().nullable().catch(null),
});

export const ONBOARDING_START = "/onboarding/about";
/** app/auth/space-home/route.ts */
const SPACE_HOME_PATH = "/auth/space-home";

export type AppUser = {
  id: string;
  email: string | null;
  displayName: string | null;
  accent: Accent;
  colorMode: ColorMode;
  timezone: string;
  /** local hour (0–6) a new day starts; earlier counts for the previous day */
  dayStartHour: number;
  /** null until onboarding is finished */
  onboardedAt: string | null;
  /** when the profile was created (ISO timestamp) */
  memberSince: string | null;
  /** the spaces that are on and where the app opens */
  spaces: SpacePrefs;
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
  await leaveSpaceThatIsOff(user.spaces);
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
      .select(
        "display_name, theme, color_mode, timezone, day_start_hour, onboarded_at, created_at, enabled_spaces, start_space",
      )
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
    email:
      typeof claimsData.claims.email === "string"
        ? claimsData.claims.email
        : null,
    displayName: profile.display_name,
    accent: profile.theme,
    colorMode: profile.color_mode,
    timezone: profile.timezone,
    dayStartHour: profile.day_start_hour,
    onboardedAt: profile.onboarded_at,
    memberSince: profile.created_at,
    spaces: normalizeSpacePrefs({
      enabled: profile.enabled_spaces,
      start: profile.start_space,
    }),
  };
});

/**
 * A page of a space the user turned off goes to their home space instead (the data is
 * kept), through /auth/space-home, which also fixes this device's space_prefs cookie.
 * The path comes from proxy.ts; without it (no proxy run) nothing moves.
 */
async function leaveSpaceThatIsOff(spaces: SpacePrefs): Promise<void> {
  const [headerList, cookieStore] = await Promise.all([headers(), cookies()]);
  const path = headerList.get(APP_PATH_HEADER);
  if (!path) return;
  const target = offSpaceRedirect(
    path,
    spaces,
    cookieStore.get(SPACE_COOKIE)?.value,
  );
  if (target !== null) redirect(SPACE_HOME_PATH);
}
