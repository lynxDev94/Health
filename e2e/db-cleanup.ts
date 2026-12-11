import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { REVIEW_STEPS } from "@/lib/rules/gtd/review-steps";

import { E2E_USER, PLAN_USER } from "./test-user";

/** The repeat of the e2e user's open Life task with this title (null = none). */
export async function openTaskRepeat(title: string): Promise<string | null> {
  let repeat: string | null = null;
  await asE2eUser(async (supabase) => {
    const { data, error } = await supabase
      .from("life_tasks")
      .select("repeat_kind")
      .eq("title", title)
      .is("completed_at", null)
      .is("deleted_at", null)
      .single();
    if (error) throw new Error(`E2E read failed: ${error.message}`);
    repeat = data.repeat_kind;
  });
  return repeat;
}

/**
 * Pays the e2e user's bill once per amount, today, through money_pay_bill (each
 * payment pays its next cycle), so one period holds several payments of one bill.
 */
export async function payBillToday(
  billName: string,
  amountsCents: number[],
): Promise<void> {
  await asE2eUser(async (supabase) => {
    const today = new Date().toISOString().slice(0, 10);
    for (const amount of amountsCents) {
      const { data: bill, error } = await supabase
        .from("money_bills")
        .select("id, next_due")
        .eq("name", billName)
        .is("deleted_at", null)
        .single();
      if (error) throw new Error(`E2E setup failed: ${error.message}`);
      const { error: payError } = await supabase.rpc("money_pay_bill", {
        p_bill_id: bill.id,
        p_due: bill.next_due,
        p_amount_cents: amount,
        p_paid_on: today,
      });
      if (payError) throw new Error(`E2E setup failed: ${payError.message}`);
    }
  });
}

/**
 * Puts the first-time planning user back to "never planned": no planned days and no
 * programs (their targets and templates go with them).
 */
export async function resetPlanUser(): Promise<void> {
  await asE2eUser(async (supabase) => {
    // RLS keeps both deletes to this user's own rows.
    for (const table of ["planned_sessions", "programs"] as const) {
      const { error } = await supabase
        .from(table)
        .delete()
        .not("id", "is", null);
      if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
    }
  }, PLAN_USER);
}

/**
 * Deletes the e2e user's follow-along sessions, straight through the local API (the
 * app has no delete for finished sessions). A finished session today stops today being
 * swapped, which later planning tests need. Refuses any non-local Supabase.
 */
export async function deleteFollowAlongSessions(): Promise<void> {
  await asE2eUser(async (supabase) => {
    // RLS keeps this to the e2e user's own rows.
    const { error } = await supabase
      .from("workout_sessions")
      .delete()
      .eq("type", "follow_along");
    if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
  });
}

/** Deletes the e2e user's meals holding an item whose name starts with `prefix`. */
export async function deleteMealsWithItem(prefix: string): Promise<void> {
  await asE2eUser(async (supabase) => {
    const { data, error } = await supabase
      .from("meal_items")
      .select("meal_id")
      .like("name", `${prefix}%`);
    if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
    const ids = [...new Set(data.map((row) => row.meal_id as string))];
    if (ids.length === 0) return;
    const { error: deleteError } = await supabase
      .from("meals")
      .delete()
      .in("id", ids);
    if (deleteError)
      throw new Error(`E2E cleanup failed: ${deleteError.message}`);
  });
}

/** Deletes the e2e user's Life tasks whose title starts with `prefix`. */
export async function deleteLifeTasks(prefix: string): Promise<void> {
  await asE2eUser(async (supabase) => {
    const { error } = await supabase
      .from("life_tasks")
      .delete()
      .like("title", `${prefix}%`);
    if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
  });
}

/** Deletes the e2e user's Life projects, notes and tags whose name starts with `prefix`. */
export async function deleteLifeItems(prefix: string): Promise<void> {
  await asE2eUser(async (supabase) => {
    const results = await Promise.all([
      supabase.from("life_projects").delete().like("name", `${prefix}%`),
      supabase.from("life_notes").delete().like("title", `${prefix}%`),
      supabase.from("life_tags").delete().ilike("name", `${prefix}%`),
    ]);
    const failed = results.find((result) => result.error);
    if (failed?.error)
      throw new Error(`E2E cleanup failed: ${failed.error.message}`);
  });
}

/** Deletes the e2e user's Life areas whose name starts with `prefix` (deleted ones too). */
export async function deleteLifeAreas(prefix: string): Promise<void> {
  await asE2eUser(async (supabase) => {
    const { error } = await supabase
      .from("life_areas")
      .delete()
      .like("name", `${prefix}%`);
    if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
  });
}

/** Empties the e2e user's inbox (deletes open inbox tasks), so processing starts clean. */
export async function clearLifeInbox(): Promise<void> {
  await asE2eUser(async (supabase) => {
    const { error } = await supabase
      .from("life_tasks")
      .delete()
      .eq("list", "inbox")
      .is("completed_at", null);
    if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
  });
}

/** Revokes the e2e user's capture tokens (tokens can't be deleted by their owner). */
export async function revokeCaptureTokens(): Promise<void> {
  await asE2eUser(async (supabase) => {
    const { error } = await supabase
      .from("life_capture_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .is("revoked_at", null);
    if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
  });
}

/** Clears every top 3 pick of the e2e user, so Focus starts with none (test setup). */
export async function clearLifeTop3(): Promise<void> {
  await asE2eUser(async (supabase) => {
    const { error } = await supabase
      .from("life_tasks")
      .update({ top3_rank: null, top3_date: null })
      .not("top3_rank", "is", null);
    if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
  });
}

/** Adds Life tasks for the e2e user straight through the local API (test setup). */
export async function insertLifeTasks(
  tasks: {
    title: string;
    list?: string;
    starred?: boolean;
    due_date?: string;
    show_from?: string;
    waiting_for?: string;
    follow_up_date?: string;
    repeat_kind?: string;
    project_id?: string;
  }[],
): Promise<void> {
  await asE2eUser(async (supabase) => {
    const { error } = await supabase.from("life_tasks").insert(tasks);
    if (error) throw new Error(`E2E setup failed: ${error.message}`);
  });
}

/** Adds a Life project for the e2e user (test setup); returns its id. */
export async function insertLifeProject(name: string): Promise<string> {
  let id = "";
  await asE2eUser(async (supabase) => {
    const { data, error } = await supabase
      .from("life_projects")
      .insert({ name })
      .select("id")
      .single();
    if (error) throw new Error(`E2E setup failed: ${error.message}`);
    id = data.id as string;
  });
  return id;
}

/**
 * Unmarks every step of the e2e user's review for `weekStart`, so the review starts
 * fresh (reviews can't be deleted; the empty row is the same as none).
 */
export async function clearLifeReview(weekStart: string): Promise<void> {
  await asE2eUser(async (supabase) => {
    for (const step of REVIEW_STEPS) {
      const { error } = await supabase.rpc("life_review_set_step", {
        p_week_start: weekStart,
        p_step: step,
        p_done: false,
      });
      if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
    }
  });
}

/**
 * Clears the e2e user's Money space, so setup starts fresh: transactions and settings
 * are deleted; periods, goals and accounts (only soft-deleted by their owner) are
 * deleted their way; categories through money_delete_category, all but Other.
 */
export async function resetMoney(): Promise<void> {
  await asE2eUser(async (supabase) => {
    // Bills only change through their functions; deleting one deletes its open task.
    const { data: bills, error: billsError } = await supabase
      .from("money_bills")
      .select("id")
      .is("deleted_at", null);
    if (billsError)
      throw new Error(`E2E cleanup failed: ${billsError.message}`);
    for (const bill of bills) {
      const { error: billError } = await supabase.rpc("money_delete_bill", {
        p_bill_id: bill.id,
        p_delete_task: true,
      });
      if (billError)
        throw new Error(`E2E cleanup failed: ${billError.message}`);
    }
    const { error: taskError } = await supabase
      .from("life_tasks")
      .delete()
      .or("title.like.Pay E2E%,title.like.E2E bill%");
    if (taskError) throw new Error(`E2E cleanup failed: ${taskError.message}`);
    const { data: periods, error: periodsError } = await supabase
      .from("money_periods")
      .select("id");
    if (periodsError)
      throw new Error(`E2E cleanup failed: ${periodsError.message}`);
    for (const period of periods) {
      const { error: periodError } = await supabase.rpc("money_delete_period", {
        p_period_id: period.id,
      });
      if (periodError)
        throw new Error(`E2E cleanup failed: ${periodError.message}`);
    }
    const now = new Date().toISOString();
    for (const table of ["money_goals", "money_accounts"] as const) {
      const { error } = await supabase
        .from(table)
        .update({ deleted_at: now })
        .is("deleted_at", null);
      if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
    }
    for (const table of [
      "money_goal_entries",
      "money_transactions",
      "money_settings",
    ] as const) {
      const { error } = await supabase
        .from(table)
        .delete()
        .not("user_id", "is", null);
      if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
    }
    const { data, error } = await supabase
      .from("money_categories")
      .select("id, is_other")
      .is("deleted_at", null);
    if (error) throw new Error(`E2E cleanup failed: ${error.message}`);
    const other = data.find((row) => row.is_other)?.id;
    for (const row of data) {
      if (row.is_other || !other) continue;
      const { error: deleteError } = await supabase.rpc(
        "money_delete_category",
        { p_category_id: row.id, p_move_to: other },
      );
      if (deleteError)
        throw new Error(`E2E cleanup failed: ${deleteError.message}`);
    }
  });
}

/**
 * Money set up for the e2e user (test setup): the given categories plus Other, and a
 * period that started two days ago with its payday on that day of the month.
 */
export async function setupMoneyWithPeriod(
  categories: { name: string; color: string }[],
): Promise<void> {
  await asE2eUser(async (supabase) => {
    const start = new Date();
    start.setUTCDate(start.getUTCDate() - 2);
    const { error } = await supabase.rpc("money_setup", {
      p_usual_salary_cents: 260000,
      p_usual_savings_cents: 40000,
      p_payday_day: start.getUTCDate(),
      p_names: categories.map((category) => category.name),
      p_colors: categories.map((category) => category.color),
    });
    if (error) throw new Error(`E2E setup failed: ${error.message}`);
    const { error: periodError } = await supabase.from("money_periods").insert({
      start_date: start.toISOString().slice(0, 10),
      salary_cents: 260000,
      savings_cents: 40000,
    });
    if (periodError)
      throw new Error(`E2E setup failed: ${periodError.message}`);
  });
}

/**
 * Adds finished pay periods for the e2e user (test setup), each with expenses per
 * category name, the day after it starts.
 */
export async function seedMoneyPeriods(
  periods: {
    startDate: string;
    salaryCents: number;
    savingsCents: number;
    expenses: Record<string, number>;
  }[],
): Promise<void> {
  await asE2eUser(async (supabase) => {
    const { data: categories, error } = await supabase
      .from("money_categories")
      .select("id, name")
      .is("deleted_at", null);
    if (error) throw new Error(`E2E setup failed: ${error.message}`);
    for (const period of periods) {
      const { error: periodError } = await supabase
        .from("money_periods")
        .insert({
          start_date: period.startDate,
          salary_cents: period.salaryCents,
          savings_cents: period.savingsCents,
        });
      if (periodError)
        throw new Error(`E2E setup failed: ${periodError.message}`);
      const day = new Date(`${period.startDate}T00:00:00Z`);
      day.setUTCDate(day.getUTCDate() + 1);
      const rows = Object.entries(period.expenses).map(([name, cents]) => {
        const category = categories.find((c) => c.name === name);
        if (!category) throw new Error(`No category ${name}`);
        return {
          kind: "expense",
          amount_cents: cents,
          category_id: category.id,
          occurred_on: day.toISOString().slice(0, 10),
        };
      });
      const { error: expenseError } = await supabase
        .from("money_transactions")
        .insert(rows);
      if (expenseError)
        throw new Error(`E2E setup failed: ${expenseError.message}`);
    }
  });
}

/**
 * Puts the e2e user's Plan back to empty and their spaces to the defaults (Plan off,
 * reopen where left off). Items are soft-deleted: clients have no hard delete.
 */
export async function resetPlan(): Promise<void> {
  await asE2eUser(async (supabase) => {
    // RLS keeps every write to this user's own rows.
    const marks = await supabase
      .from("plan_occurrences")
      .delete()
      .not("item_id", "is", null);
    if (marks.error)
      throw new Error(`E2E cleanup failed: ${marks.error.message}`);
    const items = await supabase
      .from("plan_items")
      .update({ deleted_at: new Date().toISOString() })
      .is("deleted_at", null);
    if (items.error)
      throw new Error(`E2E cleanup failed: ${items.error.message}`);
    const { data, error: userError } = await supabase.auth.getUser();
    if (userError || !data.user) throw new Error("E2E cleanup: no user.");
    const profile = await supabase
      .from("profiles")
      .update({
        enabled_spaces: ["health", "life", "money"],
        start_space: "last",
      })
      .eq("user_id", data.user.id);
    if (profile.error)
      throw new Error(`E2E cleanup failed: ${profile.error.message}`);
  });
}

async function asE2eUser(
  run: (supabase: SupabaseClient) => Promise<void>,
  user: { email: string; password: string } = E2E_USER,
): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Local Supabase URL and key are required.");
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error("E2E cleanup only runs against a local Supabase stack.");
  }
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await supabase.auth.signInWithPassword(user);
  if (signInError)
    throw new Error(`E2E sign-in failed: ${signInError.message}`);
  try {
    await run(supabase);
  } finally {
    await supabase.auth.signOut({ scope: "local" });
  }
}
