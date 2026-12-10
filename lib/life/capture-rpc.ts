import "server-only";

import { createHash } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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

let client: SupabaseClient<Database> | undefined;

/** Session-less: the anon role, which may only call life_capture_with_token. */
function anonClient(): SupabaseClient<Database> {
  if (!client) {
    const { url, publishableKey } = getSupabasePublicEnv();
    client = createClient<Database>(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

/**
 * Saves an inbox item for the owner of a capture token, through life_capture_with_token
 * (see the L3 migration), which checks the token, sizes and rate limit itself.
 */
export async function captureWithToken(input: {
  token: string;
  title: string;
  notes: string | null;
}): Promise<CaptureOutcome> {
  const { data, error } = await anonClient().rpc("life_capture_with_token", {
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
