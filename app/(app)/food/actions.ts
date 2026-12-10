"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { userToday } from "@/lib/dates/user-today";
import { isEstimatedMeal } from "@/lib/food/constants";
import { isLoggableDate } from "@/lib/food/dates";
import { editWindow, isInEditWindow } from "@/lib/rules/dates/edit-window";
import {
  gramsSchema,
  itemsForSql,
  type LogMealInput,
  logMealSchema,
  mealTypeSchema,
} from "@/lib/food/schema";
import { createClient } from "@/lib/supabase/server";
import type { ActionOutcome } from "@/lib/workouts/call-action";

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const OUTSIDE_WINDOW = "Meals can be logged for today and up to 30 days back.";
const MOVE_WINDOW = "Pick today or a day in the last 30 days.";

async function context() {
  const user = await requireAppUser();
  return {
    user,
    today: userToday(user),
    supabase: await createClient(),
  };
}

/** Logs a meal from the confirm screen (and saves it for one-tap logging if asked). */
export async function logMeal(input: LogMealInput): Promise<ActionOutcome> {
  const { today, supabase } = await context();
  const parsed = logMealSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the meal.",
    };
  const meal = parsed.data;
  if (!isLoggableDate(meal.date, today))
    return { ok: false, error: OUTSIDE_WINDOW };

  const items = itemsForSql(meal.items);
  const { error } = await supabase.rpc("log_meal", {
    p_date: meal.date,
    p_meal_type: meal.mealType,
    p_name: "",
    p_source: meal.source,
    p_estimated: isEstimatedMeal(meal.source, meal.foodScanId),
    p_items: items,
    p_food_scan_id: meal.foodScanId ?? undefined,
  });
  if (error) return { ok: false, error: SAVE_FAILED };

  // The meal is logged either way: always leave the editor (a second tap would log it
  // twice) and say on the log why it wasn't saved.
  let notice = "";
  if (meal.saveAs) {
    const { error: saveError } = await supabase.rpc("save_meal_template", {
      p_name: meal.saveAs,
      p_items: items,
    });
    if (saveError)
      notice = `&notice=${saveError.code === "23514" ? "saved-full" : "not-saved"}`;
  }

  revalidatePath("/", "layout");
  redirect(`/food?date=${meal.date}${notice}`);
}

const savedLogSchema = z.object({
  savedMealId: z.uuid(),
  date: isoDateSchema,
  mealType: mealTypeSchema,
});

/** One-tap logging of a saved meal. */
export async function logSavedMeal(
  savedMealId: string,
  date: string,
  mealType: string,
): Promise<ActionOutcome> {
  const { today, supabase } = await context();
  const input = savedLogSchema.safeParse({ savedMealId, date, mealType });
  if (!input.success) return { ok: false, error: "Invalid request." };
  if (!isLoggableDate(input.data.date, today))
    return { ok: false, error: OUTSIDE_WINDOW };

  const { error } = await supabase.rpc("log_saved_meal", {
    p_saved_meal_id: input.data.savedMealId,
    p_date: input.data.date,
    p_meal_type: input.data.mealType,
  });
  if (error)
    return {
      ok: false,
      error: error.code === "P0002" ? "That saved meal is gone." : SAVE_FAILED,
    };

  refresh();
  return { ok: true };
}

/** Changes how many grams of an item were eaten (totals follow in the database). */
export async function updateItemGrams(
  itemId: string,
  grams: number,
): Promise<ActionOutcome> {
  const { user, supabase } = await context();
  const id = z.uuid().safeParse(itemId);
  const amount = gramsSchema.safeParse(grams);
  if (!id.success || !amount.success)
    return { ok: false, error: "Enter grams between 0.1 and 5000." };

  const { data, error } = await supabase
    .from("meal_items")
    .update({ grams: Math.round(amount.data * 10) / 10 })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .select("id");
  if (error) return { ok: false, error: SAVE_FAILED };
  if (!data.length) return { ok: false, error: "That item is gone." };

  refresh();
  return { ok: true };
}

/** Deletes an item; its meal goes too when it was the last item. */
export async function deleteMealItem(itemId: string): Promise<ActionOutcome> {
  const { supabase } = await context();
  const id = z.uuid().safeParse(itemId);
  if (!id.success) return { ok: false, error: "Invalid request." };

  const { error } = await supabase.rpc("delete_meal_item", {
    p_item_id: id.data,
  });
  if (error && error.code !== "P0002") return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

export async function deleteMeal(mealId: string): Promise<ActionOutcome> {
  const { user, supabase } = await context();
  const id = z.uuid().safeParse(mealId);
  if (!id.success) return { ok: false, error: "Invalid request." };

  const { error } = await supabase
    .from("meals")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

/** Sets (not toggles) whether a day is left out of the weekly averages. */
export async function setNotFullyLogged(
  date: string,
  notFullyLogged: boolean,
): Promise<ActionOutcome> {
  const { today, supabase } = await context();
  const day = isoDateSchema.safeParse(date);
  if (!day.success || typeof notFullyLogged !== "boolean")
    return { ok: false, error: "Invalid request." };
  if (!isLoggableDate(day.data, today))
    return { ok: false, error: OUTSIDE_WINDOW };

  const { error } = await supabase
    .from("food_days")
    .upsert(
      { date: day.data, not_fully_logged: notFullyLogged },
      { onConflict: "user_id,date" },
    );
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

export async function deleteSavedMeal(
  savedMealId: string,
): Promise<ActionOutcome> {
  const { user, supabase } = await context();
  const id = z.uuid().safeParse(savedMealId);
  if (!id.success) return { ok: false, error: "Invalid request." };

  const { error } = await supabase
    .from("saved_meals")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

/** Moves a logged meal to another day (today or the 30 before); the day totals follow. */
export async function moveMeal(
  mealId: string,
  date: string,
): Promise<ActionOutcome> {
  const { user, today, supabase } = await context();
  const id = z.uuid().safeParse(mealId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const day = isoDateSchema.safeParse(date);
  if (!day.success || !isInEditWindow(day.data, today))
    return { ok: false, error: MOVE_WINDOW };

  // Only meals still in the window can move (older days are read-only).
  const { data, error } = await supabase
    .from("meals")
    .update({ date: day.data })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .gte("date", editWindow(today).min)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: SAVE_FAILED };
  if (!data) return { ok: false, error: "Invalid request." };

  revalidatePath("/", "layout");
  return { ok: true };
}
