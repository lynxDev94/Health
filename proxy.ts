import { type NextRequest, NextResponse } from "next/server";

import {
  SPACE_COOKIE,
  SPACE_PREFS_COOKIE,
  startPageRedirect,
} from "@/lib/spaces/spaces";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const response = await updateSession(request);
  // Signed out (or sent elsewhere): that redirect wins.
  if (response.headers.has("location")) return response;
  return openHomeSpace(request, response) ?? response;
}

/**
 * Opening the app at "/" goes to the user's home space: their start space, or the space
 * used last (lib/spaces/spaces.ts).
 */
function openHomeSpace(
  request: NextRequest,
  response: NextResponse,
): NextResponse | null {
  const target = startPageRedirect({
    pathname: request.nextUrl.pathname,
    fetchMode: request.headers.get("sec-fetch-mode"),
    lastSpace: request.cookies.get(SPACE_COOKIE)?.value,
    prefs: request.cookies.get(SPACE_PREFS_COOKIE)?.value,
  });
  if (target === null) return null;

  const url = request.nextUrl.clone();
  url.pathname = target;
  const redirect = NextResponse.redirect(url, 307);
  // Keep a refreshed session.
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  const cacheControl = response.headers.get("cache-control");
  if (cacheControl) redirect.headers.set("cache-control", cacheControl);
  return redirect;
}

export const config = {
  matcher: [
    // Everything except the Python API and /hooks (they check their own tokens), Next.js
    // internals and static files. /hooks may only hold token-checked route handlers: no
    // pages, since the proxy (session refresh, sign-in redirect) never runs there.
    "/((?!api/py/|hooks/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|wasm|webmanifest)$).*)",
  ],
};
