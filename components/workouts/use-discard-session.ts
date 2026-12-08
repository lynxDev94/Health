"use client";

import { useTransition } from "react";

import { discardSession } from "@/app/(app)/train/actions";
import { callAction } from "@/lib/workouts/call-action";

/**
 * Deletes the unfinished session (after a confirm) and goes back to Train. Returns
 * `discarding` so the screen can disable its other actions meanwhile.
 */
export function useDiscardSession(
  sessionId: string,
  onError: (message: string) => void,
) {
  const [discarding, startTransition] = useTransition();

  function discard() {
    if (!window.confirm("Discard this workout? Nothing from it is kept.")) {
      return;
    }
    startTransition(async () => {
      const result = await callAction(() => discardSession(sessionId));
      if (!result.ok) onError(result.error);
    });
  }

  return { discard, discarding };
}
