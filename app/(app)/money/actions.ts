"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { addDays } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import { CATEGORY_DUPLICATE } from "@/lib/money/categories";
import {
  categorySchema,
  centsSchema,
  idsSchema,
  setupSchema,
  startPeriodSchema,
  transactionSchema,
} from "@/lib/money/schemas";
import { appendPosition } from "@/lib/life/order";
import { LIMITS_PROMPT_SNOOZE_DAYS } from "@/lib/rules/money/budget";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const INVALID = "Invalid request.";
const UNIQUE_VIOLATION = "23505";
const NO_DATA_FOUND = "P0002";
/** Live categories per user (reorder takes the whole list, up to 100). */
const MAX_CATEGORIES = 50;
/** Deleted transactions stay restorable (Undo) this long, then they are purged. */
const PURGE_AFTER_MS = 24 * 60 * 60 * 1000;

type Supabase = Awaited<ReturnType<typeof createClient>>;

function firstIssue(error: z.ZodError): { field: string; message: string } {
  const issue = error.issues[0];
  return {
    field: String(issue?.path[0] ?? ""),
    message: issue?.message ?? "Check the fields.",
  };
}

/** Home, History, Categories and Back's kept pages all show money changes. */
function refreshMoney() {
  revalidatePath("/money", "layout");
}

// ---------- First-time setup and periods ----------

export type SetupResult = { ok: true } | { ok: false; error: string };

/** First-time setup: usual salary, savings and payday, and the starter categories. */
export async function setupMoney(input: {
  usualSalaryCents: number;
  usualSavingsCents: number;
  paydayDay: number;
  categories: { name: string; color: string }[];
}): Promise<SetupResult> {
  await requireAppUser();
  const parsed = setupSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: firstIssue(parsed.error).message };
  const { usualSalaryCents, usualSavingsCents, paydayDay, categories } =
    parsed.data;
  if (usualSavingsCents > usualSalaryCents)
    return { ok: false, error: "Savings can't be more than the salary." };
  const names = categories.map((category) => category.name.toLowerCase());
  if (new Set(names).size !== names.length || names.includes("other"))
    return { ok: false, error: "Each category needs its own name." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("money_setup", {
    p_usual_salary_cents: usualSalaryCents,
    p_usual_savings_cents: usualSavingsCents,
    p_payday_day: paydayDay,
    p_names: categories.map((category) => category.name),
    p_colors: categories.map((category) => category.color),
  });
  // Already set up (a second tab, a double tap) is a no-op in money_setup.
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  return { ok: true };
}

export type PeriodResult =
  | { ok: true }
  | { ok: false; error: string; field?: "salary" | "savings" | "date" };

/** Salary arrived (23b): starts a new period on its date. */
export async function startPeriod(input: {
  salary: string;
  savingsCents: number;
  startDate: string;
}): Promise<PeriodResult> {
  const user = await requireAppUser();
  const parsed = startPeriodSchema.safeParse(input);
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    return {
      ok: false,
      error: issue.message,
      field:
        issue.field === "salary"
          ? "salary"
          : issue.field === "startDate"
            ? "date"
            : "savings",
    };
  }
  const { salary, savingsCents, startDate } = parsed.data;
  if (savingsCents > salary)
    return {
      ok: false,
      error: "Savings can't be more than the salary.",
      field: "savings",
    };
  const today = userToday(user);
  if (startDate > today)
    return { ok: false, error: "Pick today or an earlier day.", field: "date" };

  const supabase = await createClient();
  const { data: latest, error: readError } = await supabase
    .from("money_periods")
    .select("start_date")
    .eq("user_id", user.id)
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (readError) return { ok: false, error: SAVE_FAILED };
  if (latest && startDate <= latest.start_date)
    return {
      ok: false,
      error:
        startDate === latest.start_date
          ? "A period already starts on that day."
          : "Pick a day after the current period started.",
      field: "date",
    };

  const { error } = await supabase.from("money_periods").insert({
    start_date: startDate,
    salary_cents: salary,
    savings_cents: savingsCents,
  });
  if (error?.code === UNIQUE_VIOLATION)
    return {
      ok: false,
      error: "A period already starts on that day.",
      field: "date",
    };
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  return { ok: true };
}

// ---------- Transactions ----------

export type TransactionResult =
  | { ok: true; id: string; amountCents: number; categoryName: string | null }
  | {
      ok: false;
      error: string;
      field?: "amount" | "note" | "category" | "date";
    };

/**
 * The category to save: the user's own live one, Other for an expense without one.
 * null when it's gone; throws when the read fails.
 */
async function expenseCategory(
  supabase: Supabase,
  userId: string,
  categoryId: string | null,
): Promise<{ id: string; name: string } | null> {
  const request = supabase
    .from("money_categories")
    .select("id, name")
    .eq("user_id", userId)
    .is("deleted_at", null);
  const { data, error } = await (
    categoryId ? request.eq("id", categoryId) : request.eq("is_other", true)
  ).maybeSingle();
  if (error) throw new Error("Could not read the category.");
  return data ?? null;
}

const TRANSACTION_FIELDS: Record<
  string,
  "amount" | "note" | "category" | "date"
> = {
  amount: "amount",
  note: "note",
  categoryId: "category",
  occurredOn: "date",
};

/**
 * Add expense / income (23a), or edit one (`id`). An expense without a category goes to
 * Other; income has none. The day is the user's today or earlier.
 */
export async function saveTransaction(
  id: string | null,
  input: {
    kind: string;
    amount: string;
    categoryId: string | null;
    note: string;
    occurredOn: string;
  },
): Promise<TransactionResult> {
  const user = await requireAppUser();
  const existingId = id === null ? null : z.uuid().safeParse(id);
  if (existingId && !existingId.success) return { ok: false, error: INVALID };
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    return {
      ok: false,
      error: issue.message,
      field: TRANSACTION_FIELDS[issue.field],
    };
  }
  const { kind, amount, note, occurredOn } = parsed.data;
  if (occurredOn > userToday(user))
    return { ok: false, error: "Pick today or an earlier day.", field: "date" };

  const supabase = await createClient();
  let category: { id: string; name: string } | null = null;
  if (kind === "expense") {
    try {
      category = await expenseCategory(
        supabase,
        user.id,
        parsed.data.categoryId,
      );
    } catch {
      return { ok: false, error: SAVE_FAILED };
    }
    if (!category)
      return {
        ok: false,
        error: "That category was deleted. Pick another one.",
        field: "category",
      };
  }
  const row = {
    kind,
    amount_cents: amount,
    category_id: category?.id ?? null,
    note,
    occurred_on: occurredOn,
  };
  const { data, error } = existingId
    ? await supabase
        .from("money_transactions")
        .update(row)
        .eq("id", existingId.data)
        .eq("user_id", user.id)
        .is("deleted_at", null)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("money_transactions")
        .insert(row)
        .select("id")
        .single();
  if (error || !data) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  // A new one lands on Home in the same round trip; Home shows "Saved" with Undo.
  if (!existingId) redirect(`/money?saved=${data.id}`);
  return {
    ok: true,
    id: data.id,
    amountCents: amount,
    categoryName: category?.name ?? null,
  };
}

/** Delete with Undo (restoreTransaction): a soft delete, purged a day later. */
export async function deleteTransaction(
  transactionId: string,
): Promise<ActionResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(transactionId);
  if (!id.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_transactions")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (error || data.length === 0) return { ok: false, error: SAVE_FAILED };
  // Purge earlier deletes (past their Undo) after the response; a failure changes nothing.
  after(async () => {
    await supabase
      .from("money_transactions")
      .delete()
      .eq("user_id", user.id)
      .lt("deleted_at", new Date(Date.now() - PURGE_AFTER_MS).toISOString());
  });
  refreshMoney();
  return { ok: true };
}

/** Undo for deleteTransaction (and for a just-saved one). */
export async function restoreTransaction(
  transactionId: string,
): Promise<ActionResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(transactionId);
  if (!id.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_transactions")
    .update({ deleted_at: null })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .not("deleted_at", "is", null)
    .select("id");
  if (error || data.length === 0) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  return { ok: true };
}

// ---------- Categories ----------

export type CategoryResult =
  | { ok: true; categoryId: string }
  | { ok: false; error: string; field?: "name" | "color" | "limit" };

function categoryInput(input: unknown) {
  const parsed = categorySchema.safeParse(input);
  if (parsed.success) return { ok: true as const, data: parsed.data };
  const issue = firstIssue(parsed.error);
  return {
    ok: false as const,
    error: issue.message,
    field:
      issue.field === "color"
        ? ("color" as const)
        : issue.field === "limitCents"
          ? ("limit" as const)
          : ("name" as const),
  };
}

/** New category, last in the list (before nothing: Other moves only by dragging). */
export async function createCategory(input: {
  name: string;
  color: string;
  limitCents: number | null;
}): Promise<CategoryResult> {
  const user = await requireAppUser();
  const parsed = categoryInput(input);
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data: live, error: readError } = await supabase
    .from("money_categories")
    .select("id, sort_order, is_other")
    .eq("user_id", user.id)
    .is("deleted_at", null);
  if (readError) return { ok: false, error: SAVE_FAILED };
  if (live.length >= MAX_CATEGORIES)
    return {
      ok: false,
      error: `Up to ${MAX_CATEGORIES} categories. Delete one first.`,
    };
  const sortOrder = await positionBeforeOther(supabase, live);
  if (sortOrder === null) return { ok: false, error: SAVE_FAILED };
  const { data, error } = await supabase
    .from("money_categories")
    .insert({
      name: parsed.data.name,
      color: parsed.data.color,
      limit_cents: parsed.data.limitCents,
      sort_order: sortOrder,
    })
    .select("id")
    .single();
  if (error?.code === UNIQUE_VIOLATION)
    return { ok: false, error: CATEGORY_DUPLICATE, field: "name" };
  if (error || !data) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  return { ok: true, categoryId: data.id };
}

/**
 * Where a new category goes: last, but before Other when Other is last (it moves one
 * step down first, so a failed insert leaves the order intact). null when that fails.
 */
async function positionBeforeOther(
  supabase: Supabase,
  live: { id: string; sort_order: number; is_other: boolean }[],
): Promise<number | null> {
  const end = appendPosition(live.map((row) => row.sort_order));
  const other = live.find((row) => row.is_other);
  const otherIsLast =
    other !== undefined &&
    live.every((row) => row.is_other || row.sort_order < other.sort_order);
  if (!other || !otherIsLast) return end;
  const { error } = await supabase
    .from("money_categories")
    .update({ sort_order: end })
    .eq("id", other.id);
  return error ? null : other.sort_order;
}

/** Rename, recolour, set or clear the limit. */
export async function updateCategory(
  categoryId: string,
  input: { name: string; color: string; limitCents: number | null },
): Promise<CategoryResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(categoryId);
  if (!id.success) return { ok: false, error: INVALID };
  const parsed = categoryInput(input);
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_categories")
    .update({
      name: parsed.data.name,
      color: parsed.data.color,
      limit_cents: parsed.data.limitCents,
    })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (error?.code === UNIQUE_VIOLATION)
    return { ok: false, error: CATEGORY_DUPLICATE, field: "name" };
  if (error || data.length === 0) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  return { ok: true, categoryId: id.data };
}

/** Delete (23e): its expenses move to `moveTo` first. Other can't be deleted. */
export async function deleteCategory(
  categoryId: string,
  moveTo: string,
): Promise<ActionResult> {
  await requireAppUser();
  const id = z.uuid().safeParse(categoryId);
  const target = z.uuid().safeParse(moveTo);
  if (!id.success || !target.success || id.data === target.data)
    return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { error } = await supabase.rpc("money_delete_category", {
    p_category_id: id.data,
    p_move_to: target.data,
  });
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "A category changed meanwhile. Try again." };
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  return { ok: true };
}

/** Categories: drag to reorder, the whole list in its new order. */
export async function reorderCategories(
  categoryIds: string[],
): Promise<ActionResult> {
  await requireAppUser();
  const ids = idsSchema(100).safeParse(categoryIds);
  if (!ids.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { error } = await supabase.rpc("money_reorder_categories", {
    p_category_ids: ids.data,
  });
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "A category changed meanwhile. Try again." };
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  return { ok: true };
}

const limitsSchema = z
  .array(z.object({ categoryId: z.uuid(), limitCents: centsSchema(0) }))
  .min(1)
  .max(100);

/** Set limits (23c): every category on screen, 0 = no limit. */
export async function saveLimits(
  entries: { categoryId: string; limitCents: number }[],
): Promise<ActionResult> {
  await requireAppUser();
  const parsed = limitsSchema.safeParse(entries);
  if (!parsed.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { error } = await supabase.rpc("money_set_limits", {
    p_category_ids: parsed.data.map((entry) => entry.categoryId),
    p_limits: parsed.data.map((entry) => entry.limitCents),
  });
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "A category changed meanwhile. Try again." };
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  return { ok: true };
}

/** "Not now" on the Set limits card: hidden for 30 days. */
export async function snoozeLimitsPrompt(): Promise<ActionResult> {
  const user = await requireAppUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_settings")
    .update({
      limits_prompt_hidden_until: addDays(
        userToday(user),
        LIMITS_PROMPT_SNOOZE_DAYS,
      ),
    })
    .eq("user_id", user.id)
    .select("user_id");
  if (error || data.length === 0) return { ok: false, error: SAVE_FAILED };
  refreshMoney();
  return { ok: true };
}

export type CategoryUsage =
  | { ok: true; count: number; totalCents: number }
  | { ok: false; error: string };

/** How many expenses a category has (all periods, not deleted): the delete sheet (23e). */
export async function categoryUsage(
  categoryId: string,
): Promise<CategoryUsage> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(categoryId);
  if (!id.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_transactions")
    .select("amount_cents")
    .eq("user_id", user.id)
    .eq("category_id", id.data)
    .is("deleted_at", null);
  if (error) return { ok: false, error: "Couldn't load. Try again." };
  return {
    ok: true,
    count: data.length,
    totalCents: data.reduce((sum, row) => sum + row.amount_cents, 0),
  };
}
