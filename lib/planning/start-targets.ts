import {
  LOWER_BODY_PATTERNS,
  type MovementPattern,
} from "@/lib/exercises/movement-pattern";
import { familyOf } from "@/lib/rules/planning/families";
import { lightenedTarget } from "@/lib/rules/planning/lighten";
import type { Family } from "@/lib/rules/planning/types";
import { nextTarget } from "@/lib/rules/workouts/progression";
import type { LoggedSet } from "@/lib/rules/workouts/types";

export type PastEntry = {
  targetReps: number | null;
  rpe: number | null;
  sets: readonly LoggedSet[];
};

/**
 * The weight to pre-fill when a planned session starts: the progression rule's target,
 * lightened when a swap asked to train this exercise's family lighter today. Null
 * without usable history (the first set sets it).
 */
export function startTargetKg(input: {
  /** finished entries, newest first */
  history: readonly PastEntry[];
  movementPattern: string | null;
  equipment: string | null;
  lighten: { family: Family; pct: number } | null;
}): number | null {
  const kettlebell = input.equipment === "kettlebell";
  const progression = nextTarget({
    history: input.history,
    lowerBody:
      input.movementPattern !== null &&
      LOWER_BODY_PATTERNS.includes(input.movementPattern as MovementPattern),
    kettlebell,
  });
  const weight = progression?.target.weightKg ?? null;
  if (weight === null || weight <= 0) return weight;
  if (
    input.lighten &&
    familyOf(input.movementPattern) === input.lighten.family
  ) {
    return lightenedTarget(weight, input.lighten.pct, kettlebell);
  }
  return weight;
}
