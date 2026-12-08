import type { LoggedSet } from "./types";

/** Above this many reps the Epley estimate is too loose to show. */
export const MAX_REPS_FOR_ESTIMATE = 12;

/**
 * Estimated one-rep max (Epley): weight × (1 + reps / 30), rounded to 0.5 kg.
 * A single rep is the weight itself. Returns null when there is nothing to estimate.
 */
export function epley1RM(weightKg: number, reps: number): number | null {
  if (!(weightKg > 0) || !Number.isInteger(reps) || reps < 1) return null;
  if (reps > MAX_REPS_FOR_ESTIMATE) return null;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 2) / 2;
}

/** Best estimated 1RM across the completed sets, or null. */
export function best1RM(sets: readonly LoggedSet[]): number | null {
  let best: number | null = null;
  for (const set of sets) {
    if (!set.done || set.weightKg === null || set.reps === null) continue;
    const estimate = epley1RM(set.weightKg, set.reps);
    if (estimate !== null && (best === null || estimate > best))
      best = estimate;
  }
  return best;
}
