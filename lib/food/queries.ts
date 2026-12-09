import "server-only";

import { cache } from "react";
import { z } from "zod";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, daysBetween } from "@/lib/dates/iso-date-math";
import { sumMacros, ZERO_MACROS } from "@/lib/rules/nutrition/day-totals";
import type { Macros } from "@/lib/rules/nutrition/types";
import type { FoodItemEntry } from "@/lib/rules/nutrition/trends";
import type { DayIntake } from "@/lib/rules/nutrition/weekly-average";
import { createClient } from "@/lib/supabase/server";

import {
  type Meal,
  type MealItem,
  MEAL_TYPES,
  type SavedMeal,
} from "./constants";

const num = z.coerce.number();

const itemRowSchema = z.object({
  id: z.string(),
  position: num,
  name: z.string(),
  grams: num,
  kcal_per_100g: num,
  protein_per_100g: num,
  carbs_per_100g: num,
  fat_per_100g: num,
  barcode: z.string().nullable(),
  kcal: num,
  protein_g: num,
  carbs_g: num,
  fat_g: num,
});

const mealRowSchema = z.object({
  id: z.string(),
  meal_type: z.enum(MEAL_TYPES),
  name: z.string().nullable(),
  source: z.string(),
  created_at: z.string(),
  meal_items: z.array(itemRowSchema),
});

const ITEM_COLUMNS =
  "id, position, name, grams, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, barcode, kcal, protein_g, carbs_g, fat_g";

function toItem(row: z.infer<typeof itemRowSchema>): MealItem {
  return {
    id: row.id,
    name: row.name,
    grams: row.grams,
    barcode: row.barcode,
    per100: {
      kcal: row.kcal_per_100g,
      protein: row.protein_per_100g,
      carbs: row.carbs_per_100g,
      fat: row.fat_per_100g,
    },
    totals: {
      kcal: row.kcal,
      protein: row.protein_g,
      carbs: row.carbs_g,
      fat: row.fat_g,
    },
  };
}

/** The meals logged on one local day, in meal order, each with its items. */
export const getDayMeals = cache(
  async (userId: string, date: IsoDate): Promise<Meal[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("meals")
      .select(
        `id, meal_type, name, source, created_at, meal_items (${ITEM_COLUMNS})`,
      )
      .eq("user_id", userId)
      .eq("date", date)
      .order("created_at");
    if (error) throw new Error("Could not load meals.");
    return z
      .array(mealRowSchema)
      .parse(data ?? [])
      .map((row) => {
        const items = row.meal_items
          .sort((a, b) => a.position - b.position)
          .map(toItem);
        return {
          id: row.id,
          mealType: row.meal_type,
          name: row.name,
          source: row.source,
          items,
          totals: sumMacros(items.map((item) => item.totals)),
        };
      })
      .sort(
        (a, b) =>
          MEAL_TYPES.indexOf(a.mealType) - MEAL_TYPES.indexOf(b.mealType),
      );
  },
);

/** kcal, protein, carbs and fat eaten on one day. */
export async function getDayTotals(
  userId: string,
  date: IsoDate,
): Promise<Macros> {
  const meals = await getDayMeals(userId, date);
  return meals.length
    ? sumMacros(meals.map((meal) => meal.totals))
    : ZERO_MACROS;
}

const rangeRowSchema = z.object({
  date: z.string(),
  meal_items: z.array(
    z.object({ name: z.string(), kcal: num, protein_g: num }),
  ),
});

/** PostgREST caps a response at 1000 rows; page through longer ranges (90 days). */
const MEAL_PAGE = 1000;

export type FoodRange = {
  /** One entry per day from `from` to `to`, with the "not fully logged" flags. */
  days: DayIntake[];
  /** Every logged item in the range (for top foods). */
  items: FoodItemEntry[];
};

/** Per-day intake and every item from `from` to `to` (inclusive). Cached per request. */
export const getFoodRange = cache(
  async (userId: string, from: IsoDate, to: IsoDate): Promise<FoodRange> => {
    const supabase = await createClient();
    const fetchMeals = async () => {
      const rows: unknown[] = [];
      for (let offset = 0; ; offset += MEAL_PAGE) {
        const { data, error } = await supabase
          .from("meals")
          .select("id, date, meal_items (name, kcal, protein_g)")
          .eq("user_id", userId)
          .gte("date", from)
          .lte("date", to)
          .order("date")
          .order("id")
          .range(offset, offset + MEAL_PAGE - 1);
        if (error) return { rows, error };
        rows.push(...data);
        if (data.length < MEAL_PAGE) return { rows, error: null };
      }
    };
    const [meals, flags] = await Promise.all([
      fetchMeals(),
      supabase
        .from("food_days")
        .select("date, not_fully_logged")
        .eq("user_id", userId)
        .gte("date", from)
        .lte("date", to),
    ]);
    if (meals.error || flags.error) throw new Error("Could not load food.");

    const days = new Map<IsoDate, DayIntake>();
    for (let i = 0; i <= daysBetween(from, to); i++) {
      const date = addDays(from, i);
      days.set(date, {
        date,
        kcal: 0,
        protein: 0,
        mealCount: 0,
        notFullyLogged: false,
      });
    }
    const items: FoodItemEntry[] = [];
    for (const row of z.array(rangeRowSchema).parse(meals.rows)) {
      const day = days.get(row.date);
      if (!day) continue;
      day.mealCount += 1;
      for (const item of row.meal_items) {
        day.kcal += item.kcal;
        day.protein += item.protein_g;
        items.push({
          date: row.date,
          name: item.name,
          kcal: item.kcal,
          protein: item.protein_g,
        });
      }
    }
    for (const flag of flags.data ?? []) {
      const day = days.get(flag.date);
      if (day) day.notFullyLogged = flag.not_fully_logged;
    }
    return { days: [...days.values()], items };
  },
);

/** Per-day intake from `from` to `to` (inclusive), with the "not fully logged" flags. */
export async function getIntakeRange(
  userId: string,
  from: IsoDate,
  to: IsoDate,
): Promise<DayIntake[]> {
  return (await getFoodRange(userId, from, to)).days;
}

const savedRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  saved_meal_items: z.array(z.object({ kcal: num, protein_g: num })),
});

/** Saved meals, newest first, with their totals. */
export const getSavedMeals = cache(
  async (userId: string, limit = 50): Promise<SavedMeal[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("saved_meals")
      .select("id, name, saved_meal_items (kcal, protein_g)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error("Could not load saved meals.");
    return z
      .array(savedRowSchema)
      .parse(data ?? [])
      .map((row) => ({
        id: row.id,
        name: row.name,
        kcal: Math.round(
          row.saved_meal_items.reduce((sum, i) => sum + i.kcal, 0),
        ),
        protein: Math.round(
          row.saved_meal_items.reduce((sum, i) => sum + i.protein_g, 0),
        ),
        itemCount: row.saved_meal_items.length,
      }));
  },
);

const savedItemSchema = itemRowSchema.pick({
  position: true,
  name: true,
  grams: true,
  kcal_per_100g: true,
  protein_per_100g: true,
  carbs_per_100g: true,
  fat_per_100g: true,
  barcode: true,
});

/** One saved meal with its items (for "edit, then log"), or null. */
export async function getSavedMeal(
  userId: string,
  id: string,
): Promise<{ name: string; items: z.infer<typeof savedItemSchema>[] } | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("saved_meals")
    .select(
      "name, saved_meal_items (position, name, grams, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, barcode)",
    )
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load the saved meal.");
  if (!data) return null;
  return {
    name: data.name,
    items: z
      .array(savedItemSchema)
      .parse(data.saved_meal_items)
      .sort((a, b) => a.position - b.position),
  };
}

/** Whether the user marked the day "not fully logged". */
export async function isDayNotFullyLogged(
  userId: string,
  date: IsoDate,
): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("food_days")
    .select("not_fully_logged")
    .eq("user_id", userId)
    .eq("date", date)
    .maybeSingle();
  if (error) throw new Error("Could not load the day.");
  return data?.not_fully_logged ?? false;
}
