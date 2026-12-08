"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  addRoutineExercise,
  deleteRoutine,
  moveRoutineExercise,
  removeRoutineExercise,
  updateRoutine,
  updateRoutineExercise,
} from "@/app/(app)/train/routines/actions";
import { useAction } from "@/components/calendar/use-action";
import { ExerciseSearch } from "@/components/workouts/exercise-search";
import { Sheet } from "@/components/workouts/sheet";
import {
  SESSION_LABELS,
  ROUTINE_TYPES,
  type SessionType,
} from "@/lib/workouts/constants";

type EditorExercise = {
  id: string;
  name: string;
  targetSets: number;
  targetReps: number;
  restSeconds: number | null;
};

const field =
  "h-11 rounded-xl border border-track bg-background px-2 text-base";

export function RoutineEditor({
  routine,
}: {
  routine: {
    id: string;
    name: string;
    type: SessionType;
    exercises: EditorExercise[];
  };
}) {
  const [name, setName] = useState(routine.name);
  const [type, setType] = useState(routine.type);
  const [adding, setAdding] = useState(false);
  const { pending, error, run } = useAction();

  return (
    <div className="flex flex-col gap-3.5">
      <section
        aria-label="Routine"
        className="flex flex-col gap-2 rounded-[18px] bg-surface p-4 lg:max-w-2xl"
      >
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Name
          <input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onBlur={() =>
              name !== routine.name &&
              run(() => updateRoutine(routine.id, name, type))
            }
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Type
          <select
            value={type}
            onChange={(e) => {
              const next = e.target.value as SessionType;
              setType(next);
              run(() => updateRoutine(routine.id, name, next));
            }}
            className={field}
          >
            {ROUTINE_TYPES.map((t) => (
              <option key={t} value={t}>
                {SESSION_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section
        aria-labelledby="exercises-heading"
        className="flex flex-col gap-2"
      >
        <h2
          id="exercises-heading"
          className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground"
        >
          EXERCISES
        </h2>
        {routine.exercises.length === 0 ? (
          <p className="rounded-[18px] bg-surface p-4 text-sm text-muted-foreground">
            No exercises yet.
          </p>
        ) : (
          <ol className="flex flex-col gap-2 lg:grid lg:grid-cols-2">
            {routine.exercises.map((exercise, index) => (
              <ExerciseRow
                key={exercise.id}
                exercise={exercise}
                first={index === 0}
                last={index === routine.exercises.length - 1}
                run={run}
                pending={pending}
              />
            ))}
          </ol>
        )}
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex h-12 items-center justify-center gap-2 rounded-button border border-track text-sm font-semibold hover:bg-muted lg:self-start lg:px-8"
        >
          <Plus size={16} aria-hidden="true" /> Add exercise
        </button>
      </section>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (
            window.confirm(
              `Delete "${routine.name}"? Plans that use it keep their days.`,
            )
          ) {
            run(() => deleteRoutine(routine.id));
          }
        }}
        className="h-12 rounded-button text-sm font-semibold text-destructive lg:self-start lg:px-8"
      >
        Delete routine
      </button>

      <Sheet
        open={adding}
        onClose={() => setAdding(false)}
        title="Add exercise"
      >
        {adding ? (
          <ExerciseSearch
            add={(exerciseId) => addRoutineExercise(routine.id, exerciseId)}
            onAdded={() => setAdding(false)}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

function ExerciseRow({
  exercise,
  first,
  last,
  run,
  pending,
}: {
  exercise: EditorExercise;
  first: boolean;
  last: boolean;
  run: ReturnType<typeof useAction>["run"];
  pending: boolean;
}) {
  const [sets, setSets] = useState(String(exercise.targetSets));
  const [reps, setReps] = useState(String(exercise.targetReps));
  const [rest, setRest] = useState(
    exercise.restSeconds === null ? "" : String(exercise.restSeconds),
  );

  const save = () =>
    run(() =>
      updateRoutineExercise({
        id: exercise.id,
        targetSets: Number(sets),
        targetReps: Number(reps),
        restSeconds: rest === "" ? null : Number(rest),
      }),
    );
  const icon =
    "flex size-11 items-center justify-center rounded-full border border-track disabled:opacity-40";

  return (
    <li className="flex flex-col gap-2 rounded-[18px] bg-surface p-4">
      <div className="flex items-center gap-1">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">
          {exercise.name}
        </p>
        <button
          type="button"
          aria-label={`Move ${exercise.name} up`}
          disabled={first || pending}
          onClick={() => run(() => moveRoutineExercise(exercise.id, "up"))}
          className={icon}
        >
          <ArrowUp size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Move ${exercise.name} down`}
          disabled={last || pending}
          onClick={() => run(() => moveRoutineExercise(exercise.id, "down"))}
          className={icon}
        >
          <ArrowDown size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Remove ${exercise.name}`}
          disabled={pending}
          onClick={() => run(() => removeRoutineExercise(exercise.id))}
          className={icon}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Sets
          <input
            aria-label={`${exercise.name} sets`}
            type="number"
            inputMode="numeric"
            min={1}
            max={20}
            value={sets}
            onChange={(e) => setSets(e.target.value)}
            onBlur={save}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Reps
          <input
            aria-label={`${exercise.name} reps`}
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            value={reps}
            onChange={(e) => setReps(e.target.value)}
            onBlur={save}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Rest (s)
          <input
            aria-label={`${exercise.name} rest seconds`}
            type="number"
            inputMode="numeric"
            min={0}
            max={600}
            step={15}
            placeholder="90"
            value={rest}
            onChange={(e) => setRest(e.target.value)}
            onBlur={save}
            className={field}
          />
        </label>
      </div>
    </li>
  );
}
