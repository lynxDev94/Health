"use client";

import { callAction } from "@/lib/workouts/call-action";
import { useEffect, useMemo, useState, useTransition } from "react";

import {
  type ExerciseOption,
  getSwapOptions,
  swapExercise,
} from "@/app/(app)/train/actions";
import { cn } from "@/lib/utils";
import { capitalise } from "@/lib/workouts/view-model";

import { CoachNoteSlot } from "./coach-note-slot";
import { ExerciseThumb } from "./exercise-thumb";
import { MediaCredits } from "./media-credits";

type SwapPickerProps = {
  sessionExerciseId: string;
  hasDoneSets: boolean;
  onSwapped: () => void;
};

const ALL = "all";

export function SwapPicker({
  sessionExerciseId,
  hasDoneSets,
  onSwapped,
}: SwapPickerProps) {
  const [options, setOptions] = useState<ExerciseOption[] | null>(null);
  const [equipment, setEquipment] = useState<string>(ALL);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void getSwapOptions(sessionExerciseId).then((found) => {
      if (cancelled) return;
      setOptions(found);
      setSelected(found[0]?.id ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionExerciseId]);

  const equipmentChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of options ?? []) {
      if (o.equipment)
        counts.set(o.equipment, (counts.get(o.equipment) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([e]) => e);
  }, [options]);

  const visible = (options ?? []).filter(
    (o) => equipment === ALL || o.equipment === equipment,
  );

  function swap() {
    if (!selected) return;
    if (
      hasDoneSets &&
      !window.confirm(
        "Swapping clears the sets logged for this exercise. Swap anyway?",
      )
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await callAction(() =>
        swapExercise(sessionExerciseId, selected),
      );
      if (result.ok) onSwapped();
      else setError(result.error);
    });
  }

  if (options === null) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Finding alternatives…
      </p>
    );
  }
  if (options.length === 0) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        No alternatives found.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div
        role="group"
        aria-label="Filter by equipment"
        className="flex flex-wrap gap-1.5"
      >
        {[ALL, ...equipmentChips].map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => setEquipment(chip)}
            aria-pressed={equipment === chip}
            className={cn(
              "h-11 rounded-full px-3.5 text-[13px]",
              equipment === chip
                ? "bg-inverse font-bold text-inverse-foreground"
                : "border border-track font-semibold text-foreground-soft",
            )}
          >
            {chip === ALL ? "All" : capitalise(chip)}
          </button>
        ))}
      </div>

      <div
        role="radiogroup"
        aria-label="Alternatives"
        className="flex max-h-[44dvh] flex-col gap-2 overflow-y-auto"
      >
        {visible.map((option) => {
          const checked = option.id === selected;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => setSelected(option.id)}
              className={cn(
                "flex items-center gap-3 rounded-2xl p-2.5 text-left",
                checked
                  ? "border-2 border-primary bg-muted"
                  : "border border-track",
              )}
            >
              <ExerciseThumb src={option.thumbSrc} className="size-12" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-2">
                  <span className="truncate text-base font-semibold capitalize">
                    {option.name}
                  </span>
                  {option.bestMatch ? (
                    <span className="shrink-0 rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-primary-foreground">
                      BEST MATCH
                    </span>
                  ) : null}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {option.detail}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "size-6 shrink-0 rounded-full",
                  checked ? "bg-primary" : "border-2 border-border-strong",
                )}
              />
            </button>
          );
        })}
      </div>

      <MediaCredits attributions={visible.map((o) => o.attribution)} />

      <CoachNoteSlot note={null} />

      <p
        role="status"
        aria-live="polite"
        className="text-sm text-destructive empty:hidden"
      >
        {error ?? ""}
      </p>
      <button
        type="button"
        onClick={swap}
        disabled={pending || !selected}
        className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground disabled:opacity-60"
      >
        {pending ? "SWAPPING…" : "SWAP IN"}
      </button>
    </div>
  );
}
