"use client";

import { Check } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { setHabitDone } from "@/app/(app)/habits/actions";
import { useUndoToast } from "@/components/ui/undo-toast";
import { cn } from "@/lib/utils";

type HabitCheckButtonProps = {
  habitId: string;
  name: string;
  done: boolean;
};

/** Optimistic check-off: fills at once, rolls back if the save fails. Unticking offers Undo. */
export function HabitCheckButton({
  habitId,
  name,
  done,
}: HabitCheckButtonProps) {
  const [optimisticDone, setOptimisticDone] = useOptimistic(done);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const { show, toast } = useUndoToast();

  function save(next: boolean) {
    setError(null);
    startTransition(async () => {
      setOptimisticDone(next);
      const result = await setHabitDone(habitId, next);
      if (!result.ok) setError(result.error);
      else if (!next) show(`Unticked: ${name}`, () => save(true));
    });
  }

  return (
    <span className="relative flex shrink-0">
      <button
        type="button"
        onClick={() => save(!optimisticDone)}
        aria-pressed={optimisticDone}
        aria-label={
          optimisticDone ? `${name}: done today. Undo` : `Mark ${name} done`
        }
        className="flex size-11 items-center justify-center rounded-xl"
      >
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-[10px] transition-colors",
            optimisticDone
              ? "bg-primary text-primary-foreground"
              : "border-2 border-border-strong",
          )}
        >
          {optimisticDone ? (
            <Check size={16} strokeWidth={3} aria-hidden="true" />
          ) : null}
        </span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {error ?? ""}
      </span>
      {error ? (
        <span
          aria-hidden="true"
          className="absolute top-full left-0 text-[10px] font-semibold whitespace-nowrap text-destructive"
        >
          Not saved
        </span>
      ) : null}
      {toast}
    </span>
  );
}
