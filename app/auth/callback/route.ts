import { type NextRequest, NextResponse } from "next/server";

import { checkAccess } from "@/lib/auth/allowlist";
import { displayNameFrom } from "@/lib/auth/display-name";
import { rememberRefusedEmail } from "@/lib/auth/no-access-cookie";
import { takePostLoginPath } from "@/lib/auth/post-login-cookie";
import { redirectWithSpacePrefs } from "@/lib/spaces/home-redirect";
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

  // "/" means the home space (start space, or the space used last while it is on).
  return redirectWithSpacePrefs(
    request,
    supabase,
    user.id,
    next === "/" ? null : next,
  );
}

function redirectTo(origin: string, path: string) {
  return NextResponse.redirect(new URL(path, origin), 303);
}
