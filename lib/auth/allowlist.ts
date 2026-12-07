import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

export type AccessStatus = "allowed" | "denied" | "error";

/**
 * Whether the signed-in user is on the allowlist, via the same SQL function the
 * RLS policies use. "error" (network, RPC failure) is kept separate from
 * "denied" so a transient failure never signs anyone out; callers fail closed
 * by not granting access, but only "denied" ends the session.
 */
export async function checkAccess(
  supabase: SupabaseClient<Database>,
): Promise<AccessStatus> {
  try {
    const { data, error } = await supabase.rpc("is_allowed");
    if (error) return "error";
    return data === true ? "allowed" : "denied";
  } catch {
    return "error";
  }
}
