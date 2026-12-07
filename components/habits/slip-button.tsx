"use client";

import { useState, useTransition } from "react";

import { logHabitSlip, undoHabitSlip } from "@/app/(app)/habits/actions";

type SlipButtonProps = { habitId: string; slipToday: boolean };

/**
 * "Log a slip" resets a streak, so it asks for a second tap (no browser dialog).
 * A slip logged today can be undone.
 */
export function SlipButton({ habitId, slipToday }: SlipButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(
    action: (id: string) => Promise<{ ok: boolean; error?: string }>,
  ) {
    setError(null);
    startTransition(async () => {
      const result = await action(habitId);
      setConfirming(false);
      if (!result.ok) setError(result.error ?? "Couldn't save.");
    });
  }

  const linkClass =
    "inline-flex min-h-11 items-center text-[13px] text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50";

  if (slipToday) {
    return (
      <span className="flex items-center gap-3">
        {error ? (
          <span role="alert" className="text-xs text-destructive">
            {error}
          </span>
        ) : null}
        <button
          type="button"
          className={linkClass}
          disabled={pending}
          onClick={() => run(undoHabitSlip)}
        >
          Undo today&apos;s slip
        </button>
      </span>
    );
  }

  return (
    <span className="flex items-center gap-3">
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
      {confirming ? (
        <>
          <button
            type="button"
            className={linkClass}
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(logHabitSlip)}
            className="inline-flex min-h-11 items-center text-[13px] font-semibold text-destructive"
          >
            Confirm slip
          </button>
        </>
      ) : (
        <button
          type="button"
          className={linkClass}
          onClick={() => setConfirming(true)}
        >
          Log a slip
        </button>
      )}
    </span>
  );
}
