import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { APP_PATH_HEADER } from "@/lib/auth/app-path";
import { isPublicPath } from "@/lib/auth/public-paths";

import type { Database } from "./database.types";
import { getSupabasePublicEnv } from "./env";

type SessionResult = {
  hasUser: boolean;
  response: NextResponse;
  /** Cache headers Supabase asks for whenever it writes auth cookies. */
  cookieHeaders: Record<string, string>;
};

/**
 * Refreshes the Supabase session cookie and guards private routes.
 *
 * This is an optimistic check (signature + expiry via getClaims, local when the
 * project uses asymmetric JWT keys). Authorization, including the allowlist,
 * happens again in requireAppUser() and in RLS.
 *
 * Fails closed: if Supabase is unreachable or misconfigured, the user is treated
 * as signed out (redirect to /login), never a 500.
 */
export async function updateSession(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isPublicPath(pathname) && !hasAuthCookie(request)) {
    return forwardRequest(request);
  }

  const { hasUser, response, cookieHeaders } = await resolveSession(request);
  if (hasUser || isPublicPath(pathname)) return response;

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  if (pathname !== "/") loginUrl.searchParams.set("next", pathname + search);

  // 303 so a POST to a private route (e.g. /auth/signout) is followed with a GET.
  const redirect = NextResponse.redirect(loginUrl, 303);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  Object.entries(cookieHeaders).forEach(([key, value]) =>
    redirect.headers.set(key, value),
  );
  return redirect;
}

/** Passes the request on, with the path it renders for requireAppUser(). */
function forwardRequest(request: NextRequest): NextResponse {
  const headers = new Headers(request.headers);
  headers.set(APP_PATH_HEADER, request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

function hasAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"));
}

async function resolveSession(request: NextRequest): Promise<SessionResult> {
  const result: SessionResult = {
    hasUser: false,
    response: forwardRequest(request),
    cookieHeaders: {},
  };

  try {
    const { url, publishableKey } = getSupabasePublicEnv();
    const supabase = createServerClient<Database>(url, publishableKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          result.response = forwardRequest(request);
          cookiesToSet.forEach(({ name, value, options }) =>
            result.response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            result.response.headers.set(key, value),
          );
          result.cookieHeaders = { ...result.cookieHeaders, ...headers };
        },
      },
    });

    // Verifies the JWT signature and expiry and refreshes an expired session.
    // Do not use getSession() here: it does not verify the token.
    const { data, error } = await supabase.auth.getClaims();
    result.hasUser = !error && Boolean(data?.claims.sub);
  } catch {
    result.hasUser = false;
  }

  return result;
}
