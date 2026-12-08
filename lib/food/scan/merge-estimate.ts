import { mergePortions } from "@/lib/rules/nutrition/merge-portions";
import { MAX_GRAMS } from "@/lib/rules/nutrition/portion";
import type { Macros } from "@/lib/rules/nutrition/types";

import type { Confidence, ScanResponse } from "./schema";

export type MergedEstimate = {
  grams: number;
  per100: Macros;
  confidence: Confidence;
};

const RANK: Record<Confidence, number> = { low: 0, medium: 1, high: 2 };

/**
 * One manual row from a text estimate: the scan may split a dish into parts, which are
 * merged into one food (`mergePortions`) with the least sure part's confidence. With
 * `grams` (an amount the user entered) that amount is kept; otherwise the estimated
 * total weight is used.
 */
export function mergeEstimate(
  items: ScanResponse["items"],
  grams?: number,
): MergedEstimate | null {
  const merged = mergePortions(items);
  if (!merged) return null;
  const confidence = items.reduce<Confidence>(
    (lowest, item) =>
      RANK[item.confidence] < RANK[lowest] ? item.confidence : lowest,
    "high",
  );
  return {
    grams: Math.min(grams ?? merged.grams, MAX_GRAMS),
    per100: merged.per100,
    confidence,
  };
}
