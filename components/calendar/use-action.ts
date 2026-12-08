"use client";

import { useCallback, useState, useTransition } from "react";

import { type ActionOutcome, callAction } from "@/lib/workouts/call-action";

/** Runs a Server Action in a transition and keeps its error for display. */
export function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    (action: () => Promise<ActionOutcome>, onDone?: () => void) => {
      setError(null);
      startTransition(async () => {
        const result = await callAction(action);
        if (result.ok) onDone?.();
        else setError(result.error);
      });
    },
    [],
  );
  return { pending, error, run, setError };
}
