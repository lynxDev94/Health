"use client";

import { useEffect, useRef, useState } from "react";

import {
  type MergedEstimate,
  mergeEstimate,
} from "@/lib/food/scan/merge-estimate";

// Loaded on demand: the scan client (with its zod schema) is ~18 kB the confirm screen
// doesn't need unless someone estimates.
const loadScanClient = () => import("@/lib/food/scan/client");

const WARM_UP_EVERY_MS = 5 * 60_000;
let warmedUpAt = 0;

/**
 * Called once a name is typed with no kcal: loads the client, wakes the scanner and fetches
 * the token, at most every few minutes rather than per item.
 */
export function warmUpEstimate(): void {
  if (Date.now() - warmedUpAt < WARM_UP_EVERY_MS) return;
  warmedUpAt = Date.now();
  void loadScanClient()
    .then((client) => client.warmUpScanner())
    // Not loaded (offline, or a new deploy): "Estimate" retries and reports it.
    .catch(() => undefined);
}

export type EstimateResult = MergedEstimate & { scanId: string };

/**
 * "Estimate" in the item form: the name and an amount go to the AI text scan, the same
 * endpoint and daily limit as "Describe what you ate". The amount is either grams the
 * user entered (kept as they are) or words like "5 pieces" (the estimate picks the grams).
 */
export function useEstimate() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const run = async (
    name: string,
    grams: number | null,
    portion = "",
  ): Promise<EstimateResult | null> => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setPending(true);
    setError(null);
    const amount = portion.trim();
    const text = amount
      ? `${name}, ${amount}`
      : grams === null
        ? name
        : `${name}, ${grams} g`;
    // Whatever happens, pending ends: the form is locked while it is set.
    try {
      const { scanText } = await loadScanClient();
      const outcome = await scanText(text, current.signal);
      if (current.signal.aborted) return null;
      if (!outcome.ok) {
        setError(outcome.message);
        return null;
      }
      const merged = mergeEstimate(
        outcome.response.items,
        amount ? undefined : (grams ?? undefined),
      );
      if (!merged) {
        setError("Couldn't recognise that food. Enter the numbers yourself.");
        return null;
      }
      return { ...merged, scanId: outcome.response.scan_id };
    } catch {
      if (!current.signal.aborted)
        setError(
          "Couldn't load the estimator. Try again or enter the numbers.",
        );
      return null;
    } finally {
      if (!current.signal.aborted) setPending(false);
    }
  };

  return { pending, error, run, clearError: () => setError(null) };
}
