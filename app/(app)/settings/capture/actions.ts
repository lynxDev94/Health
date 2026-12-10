"use server";

import { createHash, randomBytes } from "node:crypto";

import { refresh } from "next/cache";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
/** Active tokens per user: one per device is plenty. */
const MAX_ACTIVE_TOKENS = 5;

const nameSchema = z
  .string()
  .trim()
  .min(1, "Name it after the device, e.g. iPhone.")
  .max(40, "Keep it under 40 characters.");

export type CreateTokenResult =
  { ok: true; token: string } | { ok: false; error: string };

/**
 * A new capture token. Only its SHA-256 is stored; the token is returned once, to show
 * and copy, and can't be seen again.
 */
export async function createCaptureToken(
  name: string,
): Promise<CreateTokenResult> {
  const user = await requireAppUser();
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid." };

  const supabase = await createClient();
  const { count, error: countError } = await supabase
    .from("life_capture_tokens")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("revoked_at", null);
  if (countError) return { ok: false, error: SAVE_FAILED };
  if ((count ?? 0) >= MAX_ACTIVE_TOKENS)
    return {
      ok: false,
      error: `You have ${MAX_ACTIVE_TOKENS} active tokens. Revoke one first.`,
    };

  // 256 random bits: "lc_" + 43 base64url characters.
  const token = `lc_${randomBytes(32).toString("base64url")}`;
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const { error } = await supabase
    .from("life_capture_tokens")
    .insert({ name: parsed.data, token_hash: tokenHash });
  // The database caps active tokens too (check_violation), e.g. two tabs at once.
  if (error?.code === "23514")
    return {
      ok: false,
      error: `You have ${MAX_ACTIVE_TOKENS} active tokens. Revoke one first.`,
    };
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true, token };
}

/** Revoking is final: the Shortcut using this token stops working at once. */
export async function revokeCaptureToken(
  tokenId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(tokenId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("life_capture_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("revoked_at", null);
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}
