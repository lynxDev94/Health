"use client";

import { useCallback, useState, useTransition } from "react";

import { type ActionOutcome, callAction } from "@/lib/workouts/call-action";

/**
 * Runs a Server Action in a transition and keeps its error for display. `onStart` runs
 * inside the transition, so it can set `useOptimistic` state that React rolls back when
 * the action fails.
 */
export function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    (
      action: () => Promise<ActionOutcome>,
      onDone?: () => void,
      onStart?: () => void,
    ) => {
      setError(null);
      startTransition(async () => {
        onStart?.();
        const result = await callAction(action);
        if (result.ok) onDone?.();
        else setError(result.error);
      });
    },
    [],
  );
  return { pending, error, run, setError };
}
