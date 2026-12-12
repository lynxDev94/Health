import "server-only";

import { type NextRequest, NextResponse } from "next/server";

import type { createClient } from "@/lib/supabase/server";

import {
  encodeSpacePrefs,
  homeSpace,
  normalizeSpacePrefs,
  SPACE_COOKIE,
  SPACE_COOKIE_MAX_AGE,
  SPACE_PREFS_COOKIE,
  spaceById,
} from "./spaces";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Redirects to `path`, or to the user's home space when `path` is null, and stores this
 * device's copy of their spaces (space_prefs) from the profile, so proxy.ts agrees with
 * it from the next request on. A failed read keeps the plain redirect.
 */
export async function redirectWithSpacePrefs(
  request: NextRequest,
  supabase: Supabase,
  userId: string,
  path: string | null,
): Promise<NextResponse> {
  const origin = request.nextUrl.origin;
  const { data } = await supabase
    .from("profiles")
    .select("enabled_spaces, start_space")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return NextResponse.redirect(new URL(path ?? "/", origin), 303);

  const prefs = normalizeSpacePrefs({
    enabled: data.enabled_spaces,
    start: data.start_space,
  });
  const target =
    path ??
    spaceById(homeSpace(prefs, request.cookies.get(SPACE_COOKIE)?.value)).root;
  const response = NextResponse.redirect(new URL(target, origin), 303);
  response.cookies.set(SPACE_PREFS_COOKIE, encodeSpacePrefs(prefs), {
    path: "/",
    maxAge: SPACE_COOKIE_MAX_AGE,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
