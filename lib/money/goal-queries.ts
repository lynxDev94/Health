import "server-only";

import { cache } from "react";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";

import { CATEGORY_COLORS } from "./categories";
import type { MoneyAccount, MoneyGoal } from "./goals";

/** A goal gets a payday's share and the odd "Add money": a few a month at most. */
const ENTRIES_LIMIT = 5000;
const BALANCES_LIMIT = 2000;

const goalRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  target_cents: z.number().int(),
  target_month: z.string().nullable(),
  color: z.enum(CATEGORY_COLORS),
  on_payday: z.boolean(),
  created_on: z.string(),
});

const entryRowSchema = z.object({
  id: z.string(),
  goal_id: z.string(),
  amount_cents: z.number().int(),
  occurred_on: z.string(),
  period_id: z.string().nullable(),
});

/** Live goals in their order, each with its entries (oldest first). */
export const getMoneyGoals = cache(
  async (userId: string): Promise<MoneyGoal[]> => {
    const supabase = await createClient();
    const [goals, entries] = await Promise.all([
      supabase
        .from("money_goals")
        .select(
          "id, name, target_cents, target_month, color, on_payday, created_on",
        )
        .eq("user_id", userId)
        .is("deleted_at", null)
        .order("sort_order")
        .order("created_at"),
      supabase
        .from("money_goal_entries")
        .select("id, goal_id, amount_cents, occurred_on, period_id")
        .eq("user_id", userId)
        // newest first, so a cap would drop the oldest (reversed below)
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(ENTRIES_LIMIT),
    ]);
    if (goals.error || entries.error) throw new Error("Could not load goals.");
    const byGoal = new Map<string, MoneyGoal["entries"]>();
    for (const row of z.array(entryRowSchema).parse(entries.data).reverse()) {
      const list = byGoal.get(row.goal_id) ?? [];
      list.push({
        id: row.id,
        amountCents: row.amount_cents,
        occurredOn: row.occurred_on,
        periodId: row.period_id,
      });
      byGoal.set(row.goal_id, list);
    }
    return z
      .array(goalRowSchema)
      .parse(goals.data)
      .map((row) => {
        const goalEntries = byGoal.get(row.id) ?? [];
        const first = goalEntries[0]?.occurredOn;
        return {
          id: row.id,
          name: row.name,
          targetCents: row.target_cents,
          targetMonth: row.target_month,
          color: row.color,
          onPayday: row.on_payday,
          // the earlier of the day it was made and its first money (an "already saved")
          createdOn: first && first < row.created_on ? first : row.created_on,
          entries: goalEntries,
        };
      });
  },
);

const accountRowSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const balanceRowSchema = z.object({
  account_id: z.string(),
  balance_cents: z.number().int(),
  as_of: z.string(),
});

/** Live accounts in their order, each with its balances (newest first). */
export const getMoneyAccounts = cache(
  async (userId: string): Promise<MoneyAccount[]> => {
    const supabase = await createClient();
    const [accounts, balances] = await Promise.all([
      supabase
        .from("money_accounts")
        .select("id, name")
        .eq("user_id", userId)
        .is("deleted_at", null)
        .order("sort_order")
        .order("created_at"),
      supabase
        .from("money_account_balances")
        .select("account_id, balance_cents, as_of")
        .eq("user_id", userId)
        .order("as_of", { ascending: false })
        .limit(BALANCES_LIMIT),
    ]);
    if (accounts.error || balances.error)
      throw new Error("Could not load accounts.");
    const byAccount = new Map<string, MoneyAccount["balances"]>();
    for (const row of z.array(balanceRowSchema).parse(balances.data)) {
      const list = byAccount.get(row.account_id) ?? [];
      list.push({ balanceCents: row.balance_cents, asOf: row.as_of });
      byAccount.set(row.account_id, list);
    }
    return z
      .array(accountRowSchema)
      .parse(accounts.data)
      .map((row) => ({
        id: row.id,
        name: row.name,
        balances: byAccount.get(row.id) ?? [],
      }));
  },
);
