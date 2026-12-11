"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { MAX_ACCOUNTS } from "@/lib/money/goals";
import { accountNameSchema, balanceSchema } from "@/lib/money/schemas";
import { createClient } from "@/lib/supabase/server";

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const INVALID = "Invalid request.";
const NO_DATA_FOUND = "P0002";
/** Up to 20 live accounts (and 1000 balances each). */
const ACCOUNT_LIMIT = "MA001";
const ACCOUNT_GONE = "That account was deleted.";

type ActionResult = { ok: true } | { ok: false; error: string };
export type AccountResult =
  { ok: true } | { ok: false; error: string; field?: "name" | "balance" };

/** Net worth shows on Money's Home and the Accounts screen. */
function refreshAccounts() {
  revalidatePath("/money", "layout");
}

/** Today's balance of an account: replaces an earlier update the same day. */
async function saveBalance(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  accountId: string,
  balanceCents: number,
  today: string,
): Promise<ActionResult> {
  const { data: updated, error: updateError } = await supabase
    .from("money_account_balances")
    .update({ balance_cents: balanceCents })
    .eq("account_id", accountId)
    .eq("user_id", userId)
    .eq("as_of", today)
    .select("id");
  if (updateError) return { ok: false, error: SAVE_FAILED };
  if (updated.length) return { ok: true };
  const { error } = await supabase.from("money_account_balances").insert({
    account_id: accountId,
    balance_cents: balanceCents,
    as_of: today,
  });
  if (error?.code === NO_DATA_FOUND) return { ok: false, error: ACCOUNT_GONE };
  if (error?.code === ACCOUNT_LIMIT)
    return { ok: false, error: "This account has too many balances." };
  if (error) return { ok: false, error: SAVE_FAILED };
  return { ok: true };
}

/** A new account with its balance today (bank, savings, cash, a card as negative). */
export async function addAccount(input: {
  name: string;
  balance: string;
}): Promise<AccountResult> {
  const user = await requireAppUser();
  const name = accountNameSchema.safeParse(input.name);
  if (!name.success)
    return {
      ok: false,
      error: name.error.issues[0]?.message ?? INVALID,
      field: "name",
    };
  const balance = balanceSchema.safeParse(input.balance);
  if (!balance.success)
    return {
      ok: false,
      error: balance.error.issues[0]?.message ?? INVALID,
      field: "balance",
    };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_accounts")
    .insert({ name: name.data })
    .select("id")
    .single();
  if (error?.code === ACCOUNT_LIMIT)
    return { ok: false, error: `You can have up to ${MAX_ACCOUNTS} accounts.` };
  if (error) return { ok: false, error: SAVE_FAILED };
  const saved = await saveBalance(
    supabase,
    user.id,
    data.id,
    balance.data,
    userToday(user),
  );
  // No half-made account: without its balance it goes again (a retry adds it once).
  if (!saved.ok)
    await supabase
      .from("money_accounts")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", user.id);
  refreshAccounts();
  return saved;
}

/** Update an account: its name, and its balance as of today. */
export async function updateAccount(
  accountId: string,
  input: { name: string; balance: string },
): Promise<AccountResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(accountId);
  if (!id.success) return { ok: false, error: INVALID };
  const name = accountNameSchema.safeParse(input.name);
  if (!name.success)
    return {
      ok: false,
      error: name.error.issues[0]?.message ?? INVALID,
      field: "name",
    };
  const balance = balanceSchema.safeParse(input.balance);
  if (!balance.success)
    return {
      ok: false,
      error: balance.error.issues[0]?.message ?? INVALID,
      field: "balance",
    };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_accounts")
    .update({ name: name.data })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (error) return { ok: false, error: SAVE_FAILED };
  if (!data.length) return { ok: false, error: ACCOUNT_GONE };
  const saved = await saveBalance(
    supabase,
    user.id,
    id.data,
    balance.data,
    userToday(user),
  );
  refreshAccounts();
  return saved;
}

/** Delete an account (soft, its balances kept), so Undo brings it back. */
export async function deleteAccount(accountId: string): Promise<ActionResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(accountId);
  if (!id.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_accounts")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (error) return { ok: false, error: SAVE_FAILED };
  if (!data.length)
    return { ok: false, error: "That account was already deleted." };
  refreshAccounts();
  return { ok: true };
}

/** Undo of deleteAccount, while there's room for it. */
export async function restoreAccount(accountId: string): Promise<ActionResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(accountId);
  if (!id.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  // The database keeps the 20-account cap on Undo too (MA001).
  const { data, error } = await supabase
    .from("money_accounts")
    .update({ deleted_at: null })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .not("deleted_at", "is", null)
    .select("id");
  if (error?.code === ACCOUNT_LIMIT)
    return { ok: false, error: `You can have up to ${MAX_ACCOUNTS} accounts.` };
  if (error || !data.length) return { ok: false, error: SAVE_FAILED };
  refreshAccounts();
  refresh();
  return { ok: true };
}
