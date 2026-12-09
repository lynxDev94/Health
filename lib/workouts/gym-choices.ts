import type { Routine } from "@/lib/planning/queries";
import { FAMILY_LABELS } from "@/lib/planning/constants";

export type GymChoice = { id: string; name: string; detail: string };

export type GymChoices = {
  /** today's planned gym session, not done yet */
  planned: GymChoice | null;
  /** the other gym routines */
  routines: readonly GymChoice[];
};

type PlannedToday = {
  id: string;
  type: string | null;
  title: string | null;
  routineId: string | null;
  routineName: string | null;
  routineExercises: readonly unknown[];
};

/** Gym tile options: today's planned gym session first, then the other gym routines. */
export function buildGymChoices({
  planned,
  routines,
}: {
  planned: PlannedToday | undefined;
  routines: readonly Pick<
    Routine,
    "id" | "name" | "type" | "exercises" | "families"
  >[];
}): GymChoices {
  const plannedGym = planned?.type === "gym" ? planned : undefined;
  return {
    planned: plannedGym
      ? {
          id: plannedGym.id,
          name: plannedGym.routineName ?? plannedGym.title ?? "Gym",
          detail: plannedGym.routineId
            ? exerciseCount(plannedGym.routineExercises.length)
            : "Planned session",
        }
      : null,
    routines: routines
      .filter((r) => r.type === "gym" && r.id !== plannedGym?.routineId)
      .map((r) => ({
        id: r.id,
        name: r.name,
        detail: [
          exerciseCount(r.exercises.length),
          r.families.map((f) => FAMILY_LABELS[f]).join(" + ") || null,
        ]
          .filter(Boolean)
          .join(" · "),
      })),
  };
}

export function hasGymChoices(choices: GymChoices): boolean {
  return choices.planned !== null || choices.routines.length > 0;
}

function exerciseCount(n: number): string {
  return `${n} exercise${n === 1 ? "" : "s"}`;
}
