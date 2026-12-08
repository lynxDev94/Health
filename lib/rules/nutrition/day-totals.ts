import type { Macros } from "./types";

export const ZERO_MACROS: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

/** Sum of items (rounded to 0.1 to drop floating-point noise). */
export function sumMacros(items: readonly Macros[]): Macros {
  const total = items.reduce(
    (sum, item) => ({
      kcal: sum.kcal + item.kcal,
      protein: sum.protein + item.protein,
      carbs: sum.carbs + item.carbs,
      fat: sum.fat + item.fat,
    }),
    ZERO_MACROS,
  );
  const round1 = (value: number) => Math.round(value * 10) / 10;
  return {
    kcal: round1(total.kcal),
    protein: round1(total.protein),
    carbs: round1(total.carbs),
    fat: round1(total.fat),
  };
}
