"use client";

import { useState, useTransition } from "react";

import { archiveHabit } from "@/app/(app)/habits/actions";

/** Archiving hides the habit but keeps its history. Asks for a second tap. */
export function ArchiveHabitButton({ habitId }: { habitId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function archive() {
    setError(null);
    startTransition(async () => {
      const result = await archiveHabit(habitId);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-center gap-1">
      {confirming ? (
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="inline-flex min-h-11 items-center text-sm text-muted-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={archive}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-destructive disabled:opacity-50"
          >
            Archive habit
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          Archive this habit
        </button>
      )}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
