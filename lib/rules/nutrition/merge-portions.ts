import type { Macros } from "./types";

export type Portion = { grams: number; per100: Macros };

const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * Several foods eaten together, as one food: the total weight, and per-100 g values
 * weighted by each part's grams (a sandwich from its bread, filling and sauce).
 */
export function mergePortions(parts: readonly Portion[]): Portion | null {
  const grams = parts.reduce((sum, part) => sum + part.grams, 0);
  if (grams <= 0) return null;
  const per100Of = (key: keyof Macros) =>
    round1(
      parts.reduce((total, part) => total + part.per100[key] * part.grams, 0) /
        grams,
    );
  return {
    grams: round1(grams),
    per100: {
      kcal: per100Of("kcal"),
      protein: per100Of("protein"),
      carbs: per100Of("carbs"),
      fat: per100Of("fat"),
    },
  };
}
