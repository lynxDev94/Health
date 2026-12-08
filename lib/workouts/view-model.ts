import {
  LOWER_BODY_PATTERNS,
  type MovementPattern,
} from "@/lib/exercises/movement-pattern";
import { completedHistory, lastTime } from "@/lib/rules/workouts/last-time";
import { type Progression, nextTarget } from "@/lib/rules/workouts/progression";
import type { LoggedSet } from "@/lib/rules/workouts/types";

import { DEFAULT_TARGET_SETS } from "./constants";
import { formatKg } from "./format";

export type HistoryInput = {
  sessionId: string;
  date: string;
  startedAt: string;
  targetReps: number | null;
  rpe: number | null;
  sets: readonly LoggedSet[];
};

export type ExerciseInput = {
  sessionExerciseId: string;
  exerciseId: string;
  name: string;
  slug: string;
  equipment: string | null;
  movementPattern: string | null;
  muscles: string[];
  note: string | null;
  targetSets: number | null;
  targetReps: number | null;
  /** set when the session was started from a plan (progression, maybe lightened) */
  storedTargetKg?: number | null;
  /** the routine's rest time for this exercise */
  restSeconds?: number | null;
  sets: {
    id: string;
    setNumber: number;
    weightKg: number | null;
    reps: number | null;
    done: boolean;
  }[];
};

export type SetView = {
  id: string;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  done: boolean;
  /** "42.5 × 8" from the same set last time, or null */
  previous: string | null;
};

export type ExerciseView = {
  sessionExerciseId: string;
  exerciseId: string;
  name: string;
  slug: string;
  subtitle: string;
  note: string | null;
  /** "3×8 @ 42.5 kg", or null without history */
  lastTime: string | null;
  /** today's target from the progression rule */
  target: {
    weightKg: number;
    reps: number;
    delta: string | null;
    alternative: string | null;
  } | null;
  /** pre-fill values for a new set */
  suggested: { weightKg: number | null; reps: number | null };
  /** "3 × 10 · 45 kg" for the up-next list */
  plan: string;
  /** sets planned (the plan's count, or more if more were logged) */
  targetSets: number;
  /** rest between sets, null for the default */
  restSeconds: number | null;
  sets: SetView[];
  doneSets: number;
};

const isLowerBody = (pattern: string | null) =>
  pattern !== null && LOWER_BODY_PATTERNS.includes(pattern as MovementPattern);

export function buildExerciseView(
  input: ExerciseInput,
  history: readonly HistoryInput[],
  currentSessionId: string,
): ExerciseView {
  const previous = lastTime(history, currentSessionId);
  const ordered = completedHistory(history, currentSessionId) as HistoryInput[];
  const progression = nextTarget({
    history: ordered.map((h) => ({
      targetReps: h.targetReps,
      sets: h.sets,
      rpe: h.rpe,
    })),
    lowerBody: isLowerBody(input.movementPattern),
    kettlebell: input.equipment === "kettlebell",
  });
  const target = withStoredTarget(
    progression ? toTarget(progression) : null,
    input.storedTargetKg ?? null,
    input.targetReps,
  );

  const previousDone = previous?.sets.filter((s) => s.done) ?? [];
  const sets: SetView[] = [...input.sets]
    .sort((a, b) => a.setNumber - b.setNumber)
    .map((s, i) => ({
      id: s.id,
      setNumber: s.setNumber,
      weightKg: s.weightKg,
      reps: s.reps,
      done: s.done,
      previous: describeSet(previousDone[i]),
    }));

  const lastSet = sets.at(-1);
  const suggested = {
    weightKg: lastSet?.weightKg ?? target?.weightKg ?? null,
    reps: lastSet?.reps ?? target?.reps ?? input.targetReps ?? null,
  };

  return {
    sessionExerciseId: input.sessionExerciseId,
    exerciseId: input.exerciseId,
    name: input.name,
    slug: input.slug,
    subtitle: subtitle(input.equipment, input.muscles),
    note: input.note,
    lastTime: previous ? summarise(previous.sets) : null,
    target,
    suggested,
    plan: plan(input, target),
    targetSets: Math.max(sets.length, input.targetSets ?? DEFAULT_TARGET_SETS),
    restSeconds: input.restSeconds ?? null,
    sets,
    doneSets: sets.filter((s) => s.done).length,
  };
}

function toTarget(
  progression: Progression,
): NonNullable<ExerciseView["target"]> {
  const { target, alternative, reason, from } = progression;
  const change = target.weightKg - from.weightKg;
  return {
    weightKg: target.weightKg,
    reps: target.reps,
    delta:
      reason === "deload"
        ? "deload"
        : change > 0
          ? `+${formatKg(change)}`
          : reason === "repeat"
            ? "same weight"
            : null,
    alternative: alternative
      ? `or ${formatKg(alternative.weightKg)} kg × ${alternative.reps}`
      : null,
  };
}

/**
 * A target weight stored on the slot (a planned session, maybe lightened by a swap)
 * wins over today's progression; lighter than progression reads "lighter today".
 */
function withStoredTarget(
  target: ExerciseView["target"],
  storedKg: number | null,
  targetReps: number | null,
): ExerciseView["target"] {
  if (storedKg === null) return target;
  const reps = target?.reps ?? targetReps;
  if (reps === null) return target;
  if (target && storedKg === target.weightKg) return target;
  return {
    weightKg: storedKg,
    reps,
    delta: target && storedKg < target.weightKg ? "lighter today" : null,
    alternative: null,
  };
}

function describeSet(set: LoggedSet | undefined): string | null {
  if (!set || set.reps === null) return null;
  return set.weightKg
    ? `${formatKg(set.weightKg)} × ${set.reps}`
    : `${set.reps} reps`;
}

/** "3×8 @ 42.5 kg" (top weight, most common reps among completed sets). */
export function summarise(sets: readonly LoggedSet[]): string | null {
  const done = sets.filter((s) => s.done && s.reps !== null);
  if (done.length === 0) return null;
  const top = Math.max(...done.map((s) => s.weightKg ?? 0));
  const reps = mode(done.map((s) => s.reps ?? 0));
  return top > 0
    ? `${done.length}×${reps} @ ${formatKg(top)} kg`
    : `${done.length}×${reps}`;
}

function mode(values: number[]): number {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = values[0] ?? 0;
  for (const [value, count] of counts)
    if (count > (counts.get(best) ?? 0)) best = value;
  return best;
}

function subtitle(equipment: string | null, muscles: string[]): string {
  const parts = [
    equipment ? capitalise(equipment) : null,
    muscles.slice(0, 2).join(", ") || null,
  ];
  return parts.filter(Boolean).join(" · ");
}

function plan(input: ExerciseInput, target: ExerciseView["target"]): string {
  const sets = input.targetSets ?? DEFAULT_TARGET_SETS;
  const reps = input.targetReps ?? target?.reps;
  const load =
    target && target.weightKg > 0
      ? `${formatKg(target.weightKg)} kg`
      : input.equipment === "body weight"
        ? "bodyweight"
        : null;
  return [reps ? `${sets} × ${reps}` : `${sets} sets`, load]
    .filter(Boolean)
    .join(" · ");
}

export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
