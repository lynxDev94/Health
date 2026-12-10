import "server-only";

import { createHash } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { getSupabasePublicEnv } from "@/lib/supabase/env";

export type CaptureOutcome =
  "ok" | "unauthorized" | "rate_limited" | "invalid" | "error";

const OUTCOMES = new Set<string>([
  "ok",
  "unauthorized",
  "rate_limited",
  "invalid",
]);

/**
 * Saves an inbox item for the owner of a capture token, through the one database
 * function the secret key may call (life_capture_with_token; see the L3 migration). The
 * secret key never leaves this module: no client is exported, so nothing else can use
 * it to get past RLS.
 */
export async function captureWithToken(input: {
  token: string;
  title: string;
  notes: string | null;
}): Promise<CaptureOutcome> {
  const secretKey =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secretKey) return "error";
  const { url } = getSupabasePublicEnv();
  const supabase = createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("life_capture_with_token", {
    // Only the hash leaves this server: the raw token never reaches the database or its logs.
    p_token_hash: createHash("sha256")
      .update(input.token, "utf8")
      .digest("hex"),
    p_title: input.title,
    p_notes: input.notes ?? undefined,
  });
  if (error || typeof data !== "string" || !OUTCOMES.has(data)) return "error";
  return data as CaptureOutcome;
}
