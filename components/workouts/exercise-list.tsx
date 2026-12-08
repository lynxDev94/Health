import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

import type { GymExercise } from "./gym-session";

/** lg up: every exercise of the session, tap to make it the current one. */
export function ExerciseList({
  exercises,
  index,
  onSelect,
}: {
  exercises: GymExercise[];
  index: number;
  onSelect: (index: number) => void;
}) {
  if (exercises.length === 0) {
    return (
      <p className="rounded-2xl bg-surface p-4 text-sm text-muted-foreground">
        No exercises yet.
      </p>
    );
  }
  return (
    <nav aria-label="Exercises" className="flex flex-col gap-1.5">
      <h2 className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
        EXERCISES
      </h2>
      <ol className="flex flex-col gap-1.5">
        {exercises.map((e, i) => {
          const finished = e.doneSets >= e.targetSets;
          return (
            <li key={e.sessionExerciseId}>
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-current={i === index ? "step" : undefined}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors hover:bg-muted",
                  i === index
                    ? "border-primary bg-surface"
                    : "border-transparent bg-surface",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    finished
                      ? "bg-inverse text-inverse-foreground"
                      : i === index
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {finished ? <Check size={14} strokeWidth={3} /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold capitalize">
                    {e.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {e.doneSets} of {e.targetSets} sets · {e.plan}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
