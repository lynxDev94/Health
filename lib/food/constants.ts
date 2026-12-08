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
/** Manual meals can link a scan too: an item filled in with "Estimate". */
export const SCAN_LINKED_SOURCES: readonly LoggableSource[] = [
  ...SCAN_SOURCES,
  "manual",
];

/** A meal is an estimate when it came from a photo or text, or used "Estimate". */
export function isEstimatedMeal(
  source: LoggableSource,
  foodScanId: string | null | undefined,
): boolean {
  return (
    ESTIMATED_SOURCES.includes(source) ||
    (source === "manual" && Boolean(foodScanId))
  );
}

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

/**
 * The scan a meal links: the scan it came from, or else, for a manual meal, the last
 * item filled in with "Estimate". Barcode and saved meals never link one.
 */
export function linkedScanId(
  source: LoggableSource,
  scanOfSource: string | null | undefined,
  itemScanIds: readonly (string | undefined)[],
): string | null {
  if (scanOfSource) return scanOfSource;
  if (!SCAN_LINKED_SOURCES.includes(source)) return null;
  return itemScanIds.findLast((id) => id !== undefined) ?? null;
}
