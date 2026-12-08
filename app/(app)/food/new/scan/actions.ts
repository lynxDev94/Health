"use server";

import { requireAppUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user's access token, for the Bearer header on calls to the Python API (which
 * verifies it itself). The proxy has refreshed the session on this request, so it is current.
 * A server round trip instead of a browser Supabase client keeps ~70 kB off the scan screen.
 */
export async function getScanToken(): Promise<string | null> {
  await requireAppUser();
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
