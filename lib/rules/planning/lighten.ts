import { assertInt } from "../workouts/guards";
import { previousBell, roundTo2_5 } from "../workouts/progression";

/** A swap's suggested change trains the conflicting family at about 70 %. */
export const LIGHTEN_PCT = 70;

const SMALLEST_STEP_KG = 2.5;

/**
 * A target weight lightened to `pct` % of itself. Barbells and dumbbells round to
 * 2.5 kg (never to zero); kettlebells drop one bell size instead.
 */
export function lightenedTarget(
  weightKg: number,
  pct: number,
  kettlebell: boolean,
): number {
  assertInt("pct", pct, 50, 95);
  if (!(weightKg > 0)) return weightKg;
  if (kettlebell) return previousBell(weightKg);
  const rounded = roundTo2_5((weightKg * pct) / 100);
  return Math.min(weightKg, Math.max(SMALLEST_STEP_KG, rounded));
}
