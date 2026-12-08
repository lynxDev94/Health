export type SessionExerciseForRoutine = {
  exerciseId: string;
  position: number;
  targetReps: number | null;
  restSeconds: number | null;
  sets: readonly { reps: number | null; done: boolean }[];
};

export type RoutineExerciseDraft = {
  exerciseId: string;
  position: number;
  targetSets: number;
  targetReps: number;
  restSeconds: number | null;
};

const FALLBACK_REPS = 8;
const MAX_SETS = 20;

/**
 * A routine from a finished session: its exercises in order, with as many sets as were
 * completed and the most common completed reps. Exercises with nothing completed keep
 * their slot (3 sets of their target reps), so the routine matches the plan.
 */
export function routineFromSession(
  exercises: readonly SessionExerciseForRoutine[],
): RoutineExerciseDraft[] {
  return [...exercises]
    .sort((a, b) => a.position - b.position)
    .map((exercise, index) => {
      const done = exercise.sets.filter(
        (s) => s.done && s.reps !== null && s.reps > 0,
      );
      const reps =
        mostCommon(done.map((s) => s.reps ?? 0)) ??
        exercise.targetReps ??
        FALLBACK_REPS;
      return {
        exerciseId: exercise.exerciseId,
        position: index,
        targetSets: Math.min(MAX_SETS, Math.max(1, done.length || 3)),
        targetReps: Math.min(100, Math.max(1, reps)),
        restSeconds: exercise.restSeconds,
      };
    });
}

/** Most frequent value; ties go to the higher one (the working sets). */
function mostCommon(values: number[]): number | null {
  if (values.length === 0) return null;
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: number | null = null;
  for (const [value, count] of counts) {
    const bestCount = best === null ? 0 : (counts.get(best) ?? 0);
    if (
      count > bestCount ||
      (count === bestCount && best !== null && value > best)
    ) {
      best = value;
    }
  }
  return best;
}
