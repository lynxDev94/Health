"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { userToday } from "@/lib/dates/user-today";
import {
  type HabitFormRaw,
  habitFormFromData,
  habitFormSchema,
  habitIdSchema,
} from "@/lib/habits/schema";
import {
  HABIT_FREQUENCIES,
  HABIT_TYPES,
  type IsoWeekday,
} from "@/lib/habits/types";
import { canEditHabitDay } from "@/lib/rules/habits/day-states";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

export type HabitFormState = {
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
  /** What was submitted, so a failed save doesn't clear the form. */
  values?: HabitFormRaw;
};

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

/**
 * Create, edit and archive change which habits exist: refresh both pages that list them.
 * Taps (check, +, slip) use `refresh()` instead, which re-renders only the current page;
 * other pages read habits dynamically (nothing is cached), so they are fresh on navigation.
 */
function refreshHabitPages() {
  revalidatePath("/", "layout");
}

async function context() {
  const user = await requireAppUser();
  return {
    user,
    today: userToday(user),
    supabase: await createClient(),
  };
}

function fieldErrorsFrom(error: z.ZodError): HabitFormState["fieldErrors"] {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}

export async function createHabit(
  _previous: HabitFormState,
  formData: FormData,
): Promise<HabitFormState> {
  const { today, supabase } = await context();
  const values = habitFormFromData(formData);
  const parsed = habitFormSchema.safeParse(values);
  if (!parsed.success)
    return { fieldErrors: fieldErrorsFrom(parsed.error), values };

  const { error } = await supabase
    .from("habits")
    .insert({ ...parsed.data, start_date: today });
  if (error) return { error: SAVE_FAILED, values };

  refreshHabitPages();
  redirect("/habits");
}

export async function updateHabit(
  habitId: string,
  _previous: HabitFormState,
  formData: FormData,
): Promise<HabitFormState> {
  const { user, supabase } = await context();
  const id = habitIdSchema.safeParse(habitId);
  const values = habitFormFromData(formData);
  const parsed = habitFormSchema.safeParse(values);
  if (!id.success) return { error: "Habit not found." };
  if (!parsed.success)
    return { fieldErrors: fieldErrorsFrom(parsed.error), values };

  // The type can't change after creation: existing logs depend on it.
  const { type, ...changes } = parsed.data;
  const { data, error } = await supabase
    .from("habits")
    .update(changes)
    .eq("id", id.data)
    .eq("user_id", user.id)
    .eq("type", type)
    .is("archived_at", null)
    .select("id");
  if (error) return { error: SAVE_FAILED, values };
  if (!data?.length) return { error: "Habit not found.", values };

  refreshHabitPages();
  redirect(`/habits/${id.data}`);
}

export async function archiveHabit(habitId: string): Promise<ActionResult> {
  const { user, supabase } = await context();
  const id = habitIdSchema.safeParse(habitId);
  if (!id.success) return { ok: false, error: "Habit not found." };

  const { error } = await supabase
    .from("habits")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  refreshHabitPages();
  redirect("/habits");
}

const setDoneSchema = z.object({
  habitId: habitIdSchema,
  done: z.boolean(),
});

/** Sets (not toggles) today's check-off, so retries and double taps are safe. */
export async function setHabitDone(
  habitId: string,
  done: boolean,
): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const input = setDoneSchema.safeParse({ habitId, done });
  if (!input.success) return { ok: false, error: "Invalid request." };

  const { error } = input.data.done
    ? await supabase
        .from("habit_logs")
        .upsert(
          { habit_id: input.data.habitId, date: today },
          { onConflict: "habit_id,user_id,date", ignoreDuplicates: true },
        )
    : await supabase
        .from("habit_logs")
        .delete()
        .eq("habit_id", input.data.habitId)
        .eq("user_id", user.id)
        .eq("date", today)
        .is("value", null)
        .eq("slip", false);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

/** Adds the habit's own step to today's amount (atomic in SQL). */
export async function addHabitAmount(habitId: string): Promise<ActionResult> {
  const { today, supabase } = await context();
  const id = habitIdSchema.safeParse(habitId);
  if (!id.success) return { ok: false, error: "Invalid request." };

  const { data, error } = await supabase.rpc("add_habit_amount", {
    p_habit_id: id.data,
    p_date: today,
  });
  if (error || data === null) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

/** Logs a slip today for an "avoid" habit (resets its streak). */
export async function logHabitSlip(habitId: string): Promise<ActionResult> {
  const { today, supabase } = await context();
  const id = habitIdSchema.safeParse(habitId);
  if (!id.success) return { ok: false, error: "Invalid request." };

  const { error } = await supabase
    .from("habit_logs")
    .upsert(
      { habit_id: id.data, date: today, slip: true },
      { onConflict: "habit_id,user_id,date", ignoreDuplicates: true },
    );
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

/** Removes today's slip (a mis-tap); earlier slips stay. */
export async function undoHabitSlip(habitId: string): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const id = habitIdSchema.safeParse(habitId);
  if (!id.success) return { ok: false, error: "Invalid request." };

  const { error } = await supabase
    .from("habit_logs")
    .delete()
    .eq("habit_id", id.data)
    .eq("user_id", user.id)
    .eq("date", today)
    .eq("slip", true);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

const setDaySchema = z.object({
  habitId: habitIdSchema,
  date: isoDateSchema,
  marked: z.boolean(),
});

const habitDayRowSchema = z.object({
  type: z.enum(HABIT_TYPES),
  start_date: isoDateSchema,
  frequency: z.enum(HABIT_FREQUENCIES),
  days: z.array(z.number().int().min(1).max(7)).nullable(),
});

/**
 * Sets one day of the last 7 after the fact: a "do" habit done or not, an "avoid" habit
 * slipped or not. Sets rather than toggles, so retries are safe. Amount habits log with
 * "+" only, so their days can't be set here.
 */
export async function setHabitDay(
  habitId: string,
  date: string,
  marked: boolean,
): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const input = setDaySchema.safeParse({ habitId, date, marked });
  if (!input.success) return { ok: false, error: "Invalid request." };

  const { data: row, error: readError } = await supabase
    .from("habits")
    .select("type, start_date, frequency, days")
    .eq("id", input.data.habitId)
    .eq("user_id", user.id)
    .is("archived_at", null)
    .maybeSingle();
  if (readError) return { ok: false, error: SAVE_FAILED };
  const habit = habitDayRowSchema.safeParse(row);
  if (!habit.success) return { ok: false, error: "Habit not found." };
  const { type, start_date: startDate, frequency, days } = habit.data;
  const schedule = {
    type,
    startDate,
    frequency,
    days: days as IsoWeekday[] | null,
  };
  if (!canEditHabitDay(schedule, input.data.date, today)) {
    return {
      ok: false,
      error: "Only scheduled days in the last 7 days can be changed.",
    };
  }

  const slip = type === "avoid";
  const { error } = input.data.marked
    ? await supabase
        .from("habit_logs")
        .upsert(
          { habit_id: input.data.habitId, date: input.data.date, slip },
          { onConflict: "habit_id,user_id,date", ignoreDuplicates: true },
        )
    : await supabase
        .from("habit_logs")
        .delete()
        .eq("habit_id", input.data.habitId)
        .eq("user_id", user.id)
        .eq("date", input.data.date)
        .is("value", null)
        .eq("slip", slip);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}
