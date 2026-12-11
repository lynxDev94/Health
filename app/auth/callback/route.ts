import { type NextRequest, NextResponse } from "next/server";

import { checkAccess } from "@/lib/auth/allowlist";
import { displayNameFrom } from "@/lib/auth/display-name";
import { rememberRefusedEmail } from "@/lib/auth/no-access-cookie";
import { takePostLoginPath } from "@/lib/auth/post-login-cookie";
import {
  encodeSpacePrefs,
  homeSpace,
  normalizeSpacePrefs,
  SPACE_COOKIE,
  SPACE_COOKIE_MAX_AGE,
  SPACE_PREFS_COOKIE,
  spaceById,
} from "@/lib/spaces/spaces";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = await takePostLoginPath();

  if (!code) return redirectTo(origin, "/login?error=1");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    // The verifier cookie set when sign-in started is missing: it finished in another
    // browser window (e.g. Google opened from the iOS Home Screen app). Supabase reports
    // this before any network call.
    const otherBrowser = error?.code === "pkce_code_verifier_not_found";
    return redirectTo(
      origin,
      otherBrowser ? "/login?error=other-browser" : "/login?error=1",
    );
  }

  const { user } = data;

  const access = await checkAccess(supabase);
  if (access !== "allowed") {
    // Never keep a session that wasn't confirmed as allowed.
    await supabase.auth.signOut();
    if (access === "error") return redirectTo(origin, "/login?error=1");
    if (user.email) await rememberRefusedEmail(user.email);
    return redirectTo(origin, "/no-access");
  }

  const { error: profileError } = await supabase
    .from("profiles")
    .upsert(
      { user_id: user.id, display_name: displayNameFrom(user.user_metadata) },
      { onConflict: "user_id", ignoreDuplicates: true },
    );
  if (profileError) return redirectTo(origin, "/login?error=1");

  return openHomeSpace(request, supabase, user.id, next);
}

/**
 * After sign-in, "/" means the user's home space (their start space, or the space used
 * last while it is on); a deep link stays as it is. Also stores this device's copy of
 * their spaces for proxy.ts. A failed read keeps the plain redirect.
 */
async function openHomeSpace(
  request: NextRequest,
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  next: string,
) {
  const { data } = await supabase
    .from("profiles")
    .select("enabled_spaces, start_space")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return redirectTo(request.nextUrl.origin, next);

  const prefs = normalizeSpacePrefs({
    enabled: data.enabled_spaces,
    start: data.start_space,
  });
  const target =
    next === "/"
      ? spaceById(homeSpace(prefs, request.cookies.get(SPACE_COOKIE)?.value))
          .root
      : next;
  const response = redirectTo(request.nextUrl.origin, target);
  response.cookies.set(SPACE_PREFS_COOKIE, encodeSpacePrefs(prefs), {
    path: "/",
    maxAge: SPACE_COOKIE_MAX_AGE,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}

function redirectTo(origin: string, path: string) {
  return NextResponse.redirect(new URL(path, origin), 303);
}
