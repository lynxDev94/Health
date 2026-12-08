import type { LoggedSet } from "./types";

export const UPPER_BODY_STEP_KG = 2.5;
export const LOWER_BODY_STEP_KG = 5;
export const KETTLEBELL_STEP_KG = 4;
export const KETTLEBELL_EXTRA_REPS = 2;
export const DELOAD_FACTOR = 0.9;
export const DELOAD_RPE = 9;

export type PastSession = {
  /** reps aimed for; null means "the reps of the first set" */
  targetReps: number | null;
  sets: readonly LoggedSet[];
  /** the whole session's RPE, if recorded */
  rpe: number | null;
};

export type ProgressionInput = {
  /** completed entries for this exercise, newest first */
  history: readonly PastSession[];
  lowerBody: boolean;
  kettlebell: boolean;
};

export type Target = { weightKg: number; reps: number };

export type Progression = {
  reason: "increase" | "repeat" | "deload";
  /** last session's working weight and target reps */
  from: Target;
  target: Target;
  /** kettlebell only: the other way to progress (+2 reps on the same bell) */
  alternative: Target | null;
};

/**
 * Today's target from the last sessions of an exercise.
 *
 * - All sets done with all target reps → add weight (+2.5 kg upper body, +5 kg lower body).
 *   Kettlebells: next bell size (4 kg steps), or +2 reps on the same bell as the alternative.
 * - Missed reps → same weight.
 * - Missed twice in a row at the same weight, or last session RPE ≥ 9 → about −10 %,
 *   rounded to 2.5 kg (kettlebells: one bell down).
 *
 * Returns null without a usable previous session (no completed weighted set).
 */
export function nextTarget(input: ProgressionInput): Progression | null {
  const [last, previous] = input.history;
  if (!last) return null;
  const lastResult = sessionResult(last);
  if (!lastResult) return null;

  const { weightKg, reps } = lastResult;
  const previousResult = previous ? sessionResult(previous) : null;
  const missedTwice =
    !lastResult.hit &&
    previousResult !== null &&
    !previousResult.hit &&
    previousResult.weightKg === weightKg;

  if (missedTwice || (last.rpe !== null && last.rpe >= DELOAD_RPE)) {
    const lighter = deload(weightKg, input.kettlebell);
    // Already at the lightest step: there is nothing to take off, so repeat.
    return {
      reason: lighter < weightKg ? "deload" : "repeat",
      from: { weightKg, reps },
      target: { weightKg: lighter, reps },
      alternative: null,
    };
  }
  if (!lastResult.hit) {
    return {
      reason: "repeat",
      from: { weightKg, reps },
      target: { weightKg, reps },
      alternative: null,
    };
  }
  if (input.kettlebell) {
    return {
      reason: "increase",
      from: { weightKg, reps },
      target: { weightKg: nextBell(weightKg), reps },
      alternative: { weightKg, reps: reps + KETTLEBELL_EXTRA_REPS },
    };
  }
  const step = input.lowerBody ? LOWER_BODY_STEP_KG : UPPER_BODY_STEP_KG;
  return {
    reason: "increase",
    from: { weightKg, reps },
    target: { weightKg: weightKg + step, reps },
    alternative: null,
  };
}

/** Next kettlebell size up: the next multiple of 4 kg. */
export function nextBell(weightKg: number): number {
  return (Math.floor(weightKg / KETTLEBELL_STEP_KG) + 1) * KETTLEBELL_STEP_KG;
}

/** Kettlebell size one down, never below the lightest 4 kg bell. */
export function previousBell(weightKg: number): number {
  const down =
    (Math.ceil(weightKg / KETTLEBELL_STEP_KG) - 1) * KETTLEBELL_STEP_KG;
  return Math.max(KETTLEBELL_STEP_KG, down);
}

const PLATE_STEP_KG = 2.5;

export function roundTo2_5(weightKg: number): number {
  return Math.round(weightKg / PLATE_STEP_KG) * PLATE_STEP_KG;
}

/**
 * About −10 %, rounded to 2.5 kg, and always at least one 2.5 kg step lighter (plain
 * rounding would turn 7 kg into 7.5). Returns the same weight when nothing lighter is left.
 */
function deload(weightKg: number, kettlebell: boolean): number {
  if (kettlebell) return previousBell(weightKg);
  const rounded = roundTo2_5(weightKg * DELOAD_FACTOR);
  const lighter =
    rounded < weightKg
      ? rounded
      : Math.ceil(weightKg / PLATE_STEP_KG - 1 - 1e-9) * PLATE_STEP_KG;
  return lighter > 0 ? lighter : weightKg;
}

type SessionResult = { weightKg: number; reps: number; hit: boolean };

/**
 * Working weight (heaviest COMPLETED weighted set) and whether every set at that weight
 * was done with the target reps. Heavier sets left undone (a stray pre-filled row, a typo)
 * don't count; an undone set at the working weight is a miss.
 */
function sessionResult(session: PastSession): SessionResult | null {
  const weighted = session.sets.filter(
    (set): set is { weightKg: number; reps: number | null; done: boolean } =>
      set.weightKg !== null && set.weightKg > 0,
  );
  const completed = weighted.filter((set) => set.done);
  if (completed.length === 0) return null;

  const weightKg = Math.max(...completed.map((set) => set.weightKg));
  const working = weighted.filter((set) => set.weightKg === weightKg);
  const targetReps = session.targetReps ?? working[0]?.reps ?? null;
  if (targetReps === null || targetReps < 1) return null;

  const hit = working.every((set) => set.done && (set.reps ?? 0) >= targetReps);
  return { weightKg, reps: targetReps, hit };
}
