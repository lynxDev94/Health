"use client";

import { useOptimistic, useState, useTransition } from "react";

import { setHabitDone } from "@/app/(app)/habits/actions";
import { cn } from "@/lib/utils";

/** Yesterday's cell for a "do" habit: tap to tick (or untick) it after the fact. */
export function YesterdayHabitCell({
  habitId,
  name,
  done,
  dayName,
}: {
  habitId: string;
  name: string;
  done: boolean;
  dayName: string;
}) {
  const [optimisticDone, setOptimisticDone] = useOptimistic(done);
  const [error, setError] = useState(false);
  const [, startTransition] = useTransition();

  return (
    <button
      type="button"
      aria-pressed={optimisticDone}
      aria-label={[
        optimisticDone
          ? `${name}: done ${dayName}. Undo`
          : `Mark ${name} done ${dayName}`,
        error ? "Not saved, try again" : null,
      ]
        .filter(Boolean)
        .join(". ")}
      onClick={() => {
        const next = !optimisticDone;
        setError(false);
        startTransition(async () => {
          setOptimisticDone(next);
          const result = await setHabitDone(habitId, next, "yesterday").catch(
            () => ({ ok: false as const }),
          );
          if (!result.ok) setError(true);
        });
      }}
      className={cn(
        // 26 px cell with a 44 px touch area.
        "relative size-[26px] rounded-cell after:absolute after:-inset-[9px]",
        optimisticDone ? "bg-primary" : "bg-muted ring-1 ring-border-strong",
        error && "ring-2 ring-destructive",
      )}
    />
  );
}
