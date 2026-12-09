"use client";

import { ChevronRight } from "lucide-react";
import { useState, useTransition } from "react";

import {
  type ActionResult,
  startPlannedSession,
  startRoutine,
  startSession,
} from "@/app/(app)/train/actions";
import { Sheet } from "@/components/workouts/sheet";
import { cn } from "@/lib/utils";
import type { GymChoice, GymChoices } from "@/lib/workouts/gym-choices";
import { callAction } from "@/lib/workouts/call-action";

const EMPTY = "empty";
const PLANNED = "planned";

/** Picks what a gym session starts from: today's plan, a routine or nothing. One tap starts it. */
export function GymPicker({
  open,
  onClose,
  choices,
}: {
  open: boolean;
  onClose: () => void;
  choices: GymChoices;
}) {
  const [pending, startTransition] = useTransition();
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function start(key: string, action: () => Promise<ActionResult>) {
    setError(null);
    setStarting(key);
    startTransition(async () => {
      const result = await callAction(action);
      if (!result.ok) setError(result.error);
      setStarting(null);
    });
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        setError(null);
        onClose();
      }}
      title="Gym"
      subtitle="Start from a routine or an empty session."
    >
      <div className="flex flex-col gap-2">
        {choices.planned ? (
          <Option
            label="Today's plan"
            choice={choices.planned}
            starting={starting === PLANNED}
            disabled={pending}
            variant="plan"
            onClick={() => start(PLANNED, startPlannedSession)}
          />
        ) : null}
        {choices.routines.length > 0 ? (
          <ul
            aria-label="Your routines"
            className="flex flex-col rounded-[18px] bg-background px-3.5"
          >
            {choices.routines.map((routine) => (
              <li
                key={routine.id}
                className="border-b border-border last:border-b-0"
              >
                <Option
                  variant="row"
                  choice={routine}
                  starting={starting === routine.id}
                  disabled={pending}
                  onClick={() =>
                    start(routine.id, () => startRoutine(routine.id))
                  }
                />
              </li>
            ))}
          </ul>
        ) : null}
        <Option
          choice={{
            id: EMPTY,
            name: "Empty session",
            detail: "Add exercises as you go",
          }}
          variant="card"
          starting={starting === EMPTY}
          disabled={pending}
          onClick={() => start(EMPTY, () => startSession("gym"))}
        />
        <p
          role="status"
          aria-live="polite"
          className="text-sm text-destructive empty:hidden"
        >
          {error ?? ""}
        </p>
      </div>
    </Sheet>
  );
}

const OPTION_STYLES = {
  plan: "min-h-16 rounded-[18px] bg-primary px-4 py-3 text-primary-foreground",
  row: "min-h-14 py-2.5",
  card: "min-h-14 rounded-[18px] bg-background px-3.5 py-2.5",
} as const;

function Option({
  choice,
  label,
  starting,
  disabled,
  variant,
  onClick,
}: {
  choice: GymChoice;
  label?: string;
  starting: boolean;
  disabled: boolean;
  variant: keyof typeof OPTION_STYLES;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-3 text-left disabled:opacity-60",
        OPTION_STYLES[variant],
      )}
    >
      <span className="min-w-0 flex-1">
        {label ? (
          <span className="block text-[11px] font-bold tracking-[0.08em] uppercase">
            {label}
          </span>
        ) : null}
        <span className="block truncate text-sm font-semibold">
          {starting ? "Starting…" : choice.name}
        </span>
        <span
          className={cn(
            "block truncate text-xs",
            variant !== "plan" && "text-muted-foreground",
          )}
        >
          {choice.detail}
        </span>
      </span>
      <ChevronRight size={18} aria-hidden="true" className="shrink-0" />
    </button>
  );
}
