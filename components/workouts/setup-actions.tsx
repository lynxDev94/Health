"use client";

import { useState } from "react";

import { useDiscardSession } from "./use-discard-session";

type SetupActionsProps = {
  /** null on a draft: there is nothing to discard yet (backing out is enough) */
  sessionId: string | null;
  onLogManually: () => void;
};

/** Before a timer starts: log the session by hand, or throw it away. */
export function SetupActions({ sessionId, onLogManually }: SetupActionsProps) {
  const [error, setError] = useState<string | null>(null);
  const { discard, discarding } = useDiscardSession(sessionId ?? "", setError);

  if (!sessionId) {
    return (
      <button
        type="button"
        onClick={onLogManually}
        className="h-11 rounded-xl border border-track text-sm font-semibold"
      >
        Log without timer
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onLogManually}
          disabled={discarding}
          className="h-11 rounded-xl border border-track text-sm font-semibold disabled:opacity-60"
        >
          Log without timer
        </button>
        <button
          type="button"
          onClick={discard}
          disabled={discarding}
          className="h-11 rounded-xl border border-track text-sm font-semibold text-muted-foreground disabled:opacity-60"
        >
          {discarding ? "Discarding…" : "Discard workout"}
        </button>
      </div>
      <p
        role="status"
        aria-live="polite"
        className="text-sm text-destructive empty:hidden"
      >
        {error ?? ""}
      </p>
    </div>
  );
}
