import { createClient } from "@supabase/supabase-js";

import { E2E_USER } from "./test-user";

/**
 * Deletes the e2e user's follow-along sessions, straight through the local API (the
 * app has no delete for finished sessions). A finished session today stops today being
 * swapped, which later planning tests need. Refuses any non-local Supabase.
 */
export async function deleteFollowAlongSessions(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Local Supabase URL and key are required.");
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error("E2E cleanup only runs against a local Supabase stack.");
  }
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } =
    await supabase.auth.signInWithPassword(E2E_USER);
  if (signInError)
    throw new Error(`E2E sign-in failed: ${signInError.message}`);
  // RLS keeps this to the e2e user's own rows.
  const { error } = await supabase
    .from("workout_sessions")
    .delete()
    .eq("type", "follow_along");
  if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
  await supabase.auth.signOut({ scope: "local" });
}
