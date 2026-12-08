import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

import type { Database } from "./database.types";
import { getSupabasePublicEnv } from "./env";

/** Supabase client for Server Components, Server Actions and Route Handlers. One per request. */
export async function createClient() {
  // Supabase auth reads the clock (session expiry) as soon as the client starts. Waiting
  // for the request stage first keeps that read out of Next's prerender stages, which
  // would otherwise log "unstable value Date.now()" on every signed-in page. Everything
  // after this is per-user (cookies), so nothing that could be prerendered is lost.
  await connection();
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabasePublicEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
