import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { redirectWithSpacePrefs } from "@/lib/spaces/home-redirect";
import { createClient } from "@/lib/supabase/server";

/**
 * Where a page of a turned-off space sends the user (requireAppUser): the home space,
 * after rewriting this device's space_prefs cookie from the profile. A Route Handler,
 * because pages can't set cookies; without the rewrite a stale cookie could send "/"
 * straight back to the space that is off.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId)
    return NextResponse.redirect(
      new URL("/login", request.nextUrl.origin),
      303,
    );
  return redirectWithSpacePrefs(request, supabase, userId, null);
}
