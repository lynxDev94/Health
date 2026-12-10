import { z } from "zod";

import { isoDateSchema } from "@/lib/dates/iso-date-schema";

import {
  ITEM_NAME_MAX,
  LOGGABLE_SOURCES,
  MAX_ITEMS,
  MEAL_TYPES,
  SAVED_NAME_MAX,
  SCAN_LINKED_SOURCES,
} from "./constants";

export const BARCODE_PATTERN = /^\d{8,14}$/;

const per100 = z.object({
  kcal: z.number().min(0).max(900),
  protein: z.number().min(0).max(100),
  carbs: z.number().min(0).max(100),
  fat: z.number().min(0).max(100),
});

export const draftItemSchema = z.object({
  name: z.string().trim().min(1, "Name every item.").max(ITEM_NAME_MAX),
  grams: z.number().min(0.1, "Enter at least 0.1 g.").max(5000),
  per100,
  barcode: z.string().regex(BARCODE_PATTERN).nullable(),
});

export const mealTypeSchema = z.enum(MEAL_TYPES);

export const logMealSchema = z
  .object({
    date: isoDateSchema,
    mealType: mealTypeSchema,
    source: z.enum(LOGGABLE_SOURCES),
    items: z
      .array(draftItemSchema)
      .min(1, "Add at least one item.")
      .max(MAX_ITEMS, `At most ${MAX_ITEMS} items.`),
    /** set to also save the meal for one-tap logging */
    saveAs: z
      .string()
      .trim()
      .min(1, "Name the saved meal.")
      .max(SAVED_NAME_MAX)
      .nullable(),
    /** the AI scan the items came from (photo, label, text, or a manual "Estimate") */
    foodScanId: z.uuid().nullable().optional(),
  })
  .refine(
    (meal) => !meal.foodScanId || SCAN_LINKED_SOURCES.includes(meal.source),
    {
      message: "Only scanned or estimated meals link to a scan.",
      path: ["foodScanId"],
    },
  );

export type LogMealInput = z.input<typeof logMealSchema>;

/** The items as log_meal / save_meal_template expect them (per-100 g columns). */
export function itemsForSql(items: z.output<typeof draftItemSchema>[]) {
  return items.map((item) => ({
    name: item.name,
    grams: Math.round(item.grams * 10) / 10,
    kcal_per_100g: Math.round(item.per100.kcal * 10) / 10,
    protein_per_100g: Math.round(item.per100.protein * 10) / 10,
    carbs_per_100g: Math.round(item.per100.carbs * 10) / 10,
    fat_per_100g: Math.round(item.per100.fat * 10) / 10,
    barcode: item.barcode,
  }));
}

export const gramsSchema = z.number().min(0.1).max(5000);
