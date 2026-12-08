// No imports beyond types: client components use these.
import type { Macros } from "@/lib/rules/nutrition/types";

export const MEAL_TYPES = ["breakfast", "lunch", "snack", "dinner"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snack: "Snack",
  dinner: "Dinner",
};

export const MEAL_TYPE_SHORT: Record<MealType, string> = {
  breakfast: "Bkfst",
  lunch: "Lunch",
  snack: "Snack",
  dinner: "Dinner",
};

/** Sources the confirm screen logs. photo, label and text come from the AI scan. */
export const LOGGABLE_SOURCES = [
  "manual",
  "barcode",
  "saved",
  "photo",
  "label",
  "text",
] as const;
export type LoggableSource = (typeof LOGGABLE_SOURCES)[number];

/** Sources whose items come from the AI scan; a photo or typed text is an estimate. */
export const SCAN_SOURCES = ["photo", "label", "text"] as const;
export const ESTIMATED_SOURCES: readonly LoggableSource[] = ["photo", "text"];

/** How far back a meal can be logged (local days). */
export const BACKLOG_DAYS = 30;
export const MAX_ITEMS = 30;
export const ITEM_NAME_MAX = 80;
export const SAVED_NAME_MAX = 60;
export const MAX_SAVED_MEALS = 50;
export const GRAMS_STEP = 10;

export type MealItem = {
  id: string;
  name: string;
  grams: number;
  per100: Macros;
  totals: Macros;
  barcode: string | null;
};

export type Meal = {
  id: string;
  mealType: MealType;
  name: string | null;
  source: string;
  items: MealItem[];
  totals: Macros;
};

export type SavedMeal = {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  itemCount: number;
};

/** An item on the confirm screen before it is saved. */
export type DraftItem = {
  key: string;
  name: string;
  grams: number;
  per100: Macros;
  barcode: string | null;
  /** set on items from the AI scan */
  confidence?: "high" | "medium" | "low";
};
