"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { addDays } from "@/lib/dates/iso-date-math";
import { todayInZone } from "@/lib/dates/today-in-zone";
import {
  type HabitFormRaw,
  habitFormFromData,
  habitFormSchema,
  habitIdSchema,
} from "@/lib/habits/schema";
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
    today: todayInZone(user.timezone),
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
  redirect("/habits");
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
  day: z.enum(["today", "yesterday"]),
});

/**
 * Sets (not toggles) a check-off, so retries and double taps are safe. Today, or
 * yesterday for something done but not ticked in time; the server picks the date.
 */
export async function setHabitDoneToday(
  habitId: string,
  done: boolean,
  day: "today" | "yesterday" = "today",
): Promise<ActionResult> {
  const { user, today: localToday, supabase } = await context();
  const input = setDoneSchema.safeParse({ habitId, done, day });
  if (!input.success) return { ok: false, error: "Invalid request." };
  const today =
    input.data.day === "yesterday" ? addDays(localToday, -1) : localToday;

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
