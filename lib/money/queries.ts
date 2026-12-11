import "server-only";

import { cache } from "react";
import { z } from "zod";

import type { IsoDate } from "@/lib/dates/iso-date";
import type { Expense, Period } from "@/lib/rules/money/budget";
import { sortPeriods } from "@/lib/rules/money/budget";
import { likePattern } from "@/lib/life/search-pattern";
import { createClient } from "@/lib/supabase/server";

import { CATEGORY_COLORS, type MoneyCategory } from "./categories";

export type MoneySettings = {
  usualSalaryCents: number;
  usualSavingsCents: number;
  paydayDay: number;
  limitsPromptHiddenUntil: IsoDate | null;
  /** "Include Money in coach reviews" */
  coachAccess: boolean;
};

export type MoneyPeriod = Period & { id: string };

export type MoneyTransaction = {
  id: string;
  kind: "expense" | "income";
  amountCents: number;
  categoryId: string | null;
  note: string | null;
  occurredOn: IsoDate;
  createdAt: string;
  /** set when it is a bill payment (always an expense) */
  billId: string | null;
};

const settingsRowSchema = z.object({
  usual_salary_cents: z.number().int(),
  usual_savings_cents: z.number().int(),
  payday_day: z.number().int(),
  limits_prompt_hidden_until: z.string().nullable(),
  coach_access: z.boolean(),
});

/** Null until first-time setup is done. */
export const getMoneySettings = cache(
  async (userId: string): Promise<MoneySettings | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("money_settings")
      .select(
        "usual_salary_cents, usual_savings_cents, payday_day, limits_prompt_hidden_until, coach_access",
      )
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error("Could not load money settings.");
    if (!data) return null;
    const row = settingsRowSchema.parse(data);
    return {
      usualSalaryCents: row.usual_salary_cents,
      usualSavingsCents: row.usual_savings_cents,
      paydayDay: row.payday_day,
      limitsPromptHiddenUntil: row.limits_prompt_hidden_until,
      coachAccess: row.coach_access,
    };
  },
);

const periodRowSchema = z.object({
  id: z.string(),
  start_date: z.string(),
  salary_cents: z.number().int(),
  savings_cents: z.number().int(),
});

/** Every period, oldest first (a few a month at most, so all of them). */
export const getMoneyPeriods = cache(
  async (userId: string): Promise<MoneyPeriod[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("money_periods")
      .select("id, start_date, salary_cents, savings_cents")
      .eq("user_id", userId)
      .order("start_date");
    if (error) throw new Error("Could not load pay periods.");
    return sortPeriods(
      z
        .array(periodRowSchema)
        .parse(data)
        .map((row) => ({
          id: row.id,
          startDate: row.start_date,
          salaryCents: row.salary_cents,
          savingsCents: row.savings_cents,
        })),
    );
  },
);

const categoryRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.enum(CATEGORY_COLORS),
  limit_cents: z.number().int().nullable(),
  is_other: z.boolean(),
});

/** The live categories in their order. */
export const getMoneyCategories = cache(
  async (userId: string): Promise<MoneyCategory[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("money_categories")
      .select("id, name, color, limit_cents, is_other")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at");
    if (error) throw new Error("Could not load categories.");
    return z
      .array(categoryRowSchema)
      .parse(data)
      .map((row) => ({
        id: row.id,
        name: row.name,
        color: row.color,
        limitCents: row.limit_cents,
        isOther: row.is_other,
      }));
  },
);

const spendRowSchema = z.object({
  period_start: z.string(),
  category_id: z.string(),
  spent_cents: z.number().int(),
  expenses: z.number().int(),
});

/**
 * Spent per period and category from `from` on, summed in the database
 * (money_period_spend). Each total is dated at its period's start, so the rules in
 * lib/rules/money read it like one expense of that period. With `days`, only the first
 * `days` days of each period count. Always the signed-in user's own rows (RLS).
 */
export type PeriodSpend = Expense & { expenses: number };

export const getPeriodSpend = cache(
  async (from: IsoDate, days: number | null = null): Promise<PeriodSpend[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("money_period_spend", {
      p_from: from,
      p_days: days ?? undefined,
    });
    if (error) throw new Error("Could not load spending.");
    return z
      .array(spendRowSchema)
      .parse(data)
      .map((row) => ({
        occurredOn: row.period_start,
        categoryId: row.category_id,
        amountCents: row.spent_cents,
        expenses: row.expenses,
      }));
  },
);

const noteRowSchema = z.object({
  note: z.string().nullable(),
  category_id: z.string(),
});

/** Recent expenses with a note, newest first (the note → category memory). */
export async function getRecentNotedExpenses(
  userId: string,
): Promise<{ note: string | null; categoryId: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_transactions")
    .select("note, category_id")
    .eq("user_id", userId)
    .eq("kind", "expense")
    .is("deleted_at", null)
    .not("note", "is", null)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("Could not load notes.");
  return z
    .array(noteRowSchema)
    .parse(data)
    .map((row) => ({ note: row.note, categoryId: row.category_id }));
}

const transactionRowSchema = z.object({
  id: z.string(),
  kind: z.enum(["expense", "income"]),
  amount_cents: z.number().int(),
  category_id: z.string().nullable(),
  note: z.string().nullable(),
  occurred_on: z.string(),
  created_at: z.string(),
  bill_id: z.string().nullable(),
});

const TRANSACTION_COLUMNS =
  "id, kind, amount_cents, category_id, note, occurred_on, created_at, bill_id";

function toTransaction(
  row: z.infer<typeof transactionRowSchema>,
): MoneyTransaction {
  return {
    id: row.id,
    kind: row.kind,
    amountCents: row.amount_cents,
    categoryId: row.category_id,
    note: row.note,
    occurredOn: row.occurred_on,
    createdAt: row.created_at,
    billId: row.bill_id,
  };
}

/** One transaction (not deleted), for editing. */
export async function getMoneyTransaction(
  userId: string,
  id: string,
): Promise<MoneyTransaction | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("user_id", userId)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error("Could not load the transaction.");
  return data ? toTransaction(transactionRowSchema.parse(data)) : null;
}

/** History rows per page ("Show more" loads the next page). */
export const HISTORY_LIMIT = 300;

/**
 * Transactions newest first, between `from` and `to` (exclusive; null = open), maybe
 * one category, maybe a search: the note contains the text, or the amount matches
 * ("23" finds €23.00–€23.99, "23.40" exactly).
 */
export async function getMoneyHistory(
  userId: string,
  filter: {
    from: IsoDate | null;
    to: IsoDate | null;
    categoryId: string | null;
    /** only bill payments */
    billsOnly: boolean;
    query: string;
    amountRange: { min: number; max: number } | null;
    /** rows at most (pages of HISTORY_LIMIT) */
    limit: number;
  },
): Promise<MoneyTransaction[]> {
  const supabase = await createClient();
  let request = supabase
    .from("money_transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("user_id", userId)
    .is("deleted_at", null);
  if (filter.from) request = request.gte("occurred_on", filter.from);
  if (filter.to) request = request.lt("occurred_on", filter.to);
  if (filter.categoryId) request = request.eq("category_id", filter.categoryId);
  if (filter.billsOnly) request = request.not("bill_id", "is", null);
  const pattern = likePattern(filter.query);
  if (pattern) {
    const amount = filter.amountRange
      ? `,and(amount_cents.gte.${filter.amountRange.min},amount_cents.lte.${filter.amountRange.max})`
      : "";
    request = request.or(`note.ilike.${pattern}${amount}`);
  }
  const { data, error } = await request
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(filter.limit);
  if (error) throw new Error("Could not load history.");
  return z.array(transactionRowSchema).parse(data).map(toTransaction);
}
