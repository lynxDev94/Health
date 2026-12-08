"use client";

import { Check, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { saveSet } from "@/app/(app)/train/actions";
import { callAction } from "@/lib/workouts/call-action";
import { cn } from "@/lib/utils";
import { formatKg } from "@/lib/workouts/format";
import type { SetView } from "@/lib/workouts/view-model";

type SetRowProps = {
  set: SetView;
  exerciseName: string;
  /** the last set, while not done, can be removed */
  removable: boolean;
  onCompleted: () => void;
  onRemove: (setId: string) => void;
};

const toText = (
  value: number | null,
  format: (v: number) => string = String,
) => (value === null ? "" : format(value));

/**
 * One set. Weight, reps and done live in local state from the first render on, so a
 * server refresh never overwrites what the user is typing; the server copy is the record.
 */
export function SetRow({
  set,
  exerciseName,
  removable,
  onCompleted,
  onRemove,
}: SetRowProps) {
  const [weight, setWeight] = useState(toText(set.weightKg, formatKg));
  const [reps, setReps] = useState(toText(set.reps));
  const [done, setDone] = useState(set.done);
  const [saved, setSaved] = useState({ weight, reps, done });
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function save(next: { weight: string; reps: string; done: boolean }) {
    setError(null);
    startTransition(async () => {
      const result = await callAction(() =>
        saveSet({
          setId: set.id,
          weightKg: next.weight,
          reps: next.reps,
          done: next.done,
        }),
      );
      if (result.ok) {
        setSaved(next);
      } else {
        setError(result.error);
        setDone(saved.done);
      }
    });
  }

  function toggleDone() {
    const nextDone = !done;
    setDone(nextDone);
    // The rest timer starts on the tap, not after the round trip.
    if (nextDone) onCompleted();
    save({ weight, reps, done: nextDone });
  }

  function saveIfChanged() {
    if (weight !== saved.weight || reps !== saved.reps)
      save({ weight, reps, done });
  }

  const label = `Set ${set.setNumber}`;
  return (
    <div className="grid min-h-14 grid-cols-[28px_1fr_68px_56px_44px] items-center gap-2 border-t border-border">
      <span className={cn("font-bold", !done && "text-primary-text")}>
        {set.setNumber}
      </span>
      <span className="truncate text-[13px] text-muted-foreground">
        {set.previous ?? "—"}
      </span>
      <label>
        <span className="sr-only">{label} weight in kg</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          onBlur={saveIfChanged}
          placeholder="kg"
          className="h-11 w-full rounded-[10px] border border-track bg-background text-center text-base font-semibold focus:border-primary focus:outline-none"
        />
      </label>
      <label>
        <span className="sr-only">{label} reps</span>
        <input
          inputMode="numeric"
          autoComplete="off"
          value={reps}
          onChange={(e) => setReps(e.target.value)}
          onBlur={saveIfChanged}
          placeholder="reps"
          className="h-11 w-full rounded-[10px] border border-track bg-background text-center text-base font-semibold focus:border-primary focus:outline-none"
        />
      </label>
      <button
        type="button"
        onClick={toggleDone}
        aria-pressed={done}
        aria-label={
          done
            ? `${label} of ${exerciseName} done. Undo`
            : `Complete set ${set.setNumber}`
        }
        className={cn(
          "flex size-11 items-center justify-center rounded-[10px]",
          done
            ? "bg-primary text-primary-foreground"
            : "border-2 border-border-strong text-muted-foreground",
        )}
      >
        <Check size={18} strokeWidth={3} aria-hidden="true" />
      </button>
      {error || (removable && !done) ? (
        <div className="col-span-5 -mt-1 flex items-center justify-between pb-1.5">
          <span
            role="status"
            aria-live="polite"
            className="text-xs text-destructive"
          >
            {error ?? ""}
          </span>
          {removable && !done ? (
            <button
              type="button"
              onClick={() => onRemove(set.id)}
              className="flex h-11 items-center gap-1 text-xs text-muted-foreground"
            >
              <Trash2 size={14} aria-hidden="true" />
              Remove set {set.setNumber}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Placeholder while a new set is being created on the server. */
export function PendingSetRow({ setNumber }: { setNumber: number }) {
  return (
    <div
      aria-busy="true"
      aria-label={`Adding set ${setNumber}`}
      className="grid min-h-14 grid-cols-[28px_1fr_68px_56px_44px] items-center gap-2 border-t border-border opacity-60"
    >
      <span className="font-bold">{setNumber}</span>
      <span />
      <span className="h-11 animate-pulse rounded-[10px] bg-muted" />
      <span className="h-11 animate-pulse rounded-[10px] bg-muted" />
      <span className="size-11 rounded-[10px] border-2 border-border-strong" />
    </div>
  );
}
