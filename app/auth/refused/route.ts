import { type NextRequest, NextResponse } from "next/server";

import { checkAccess } from "@/lib/auth/allowlist";
import { rememberRefusedEmail } from "@/lib/auth/no-access-cookie";
import { createClient } from "@/lib/supabase/server";

/**
 * Signs out a session that is no longer on the allowlist. Pages redirect here
 * because Server Components cannot clear cookies; a Route Handler can.
 * Only a confirmed "denied" ends the session, so a cross-site link to this GET
 * route cannot sign out an allowed user, and neither can a transient error.
 */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const supabase = await createClient();
  const access = await checkAccess(supabase);

  if (access !== "denied") {
    return NextResponse.redirect(new URL("/", origin), 303);
  }

  const { data } = await supabase.auth.getUser();
  if (data.user?.email) await rememberRefusedEmail(data.user.email);
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/no-access", origin), 303);
}
