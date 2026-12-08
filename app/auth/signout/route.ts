import { type NextRequest, NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

// POST only, so a link or image tag on another site cannot sign the user out.
export async function POST(request: NextRequest) {
  // Defence in depth on top of SameSite=Lax cookies: only this site's own form may post.
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin)
    return new NextResponse(null, { status: 403 });
  const supabase = await createClient();
  // This device only: logging out on a laptop doesn't log the phone out.
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL("/login", request.nextUrl.origin), {
    status: 303,
  });
}
