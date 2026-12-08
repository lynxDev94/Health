"use client";

import { callAction } from "@/lib/workouts/call-action";
import { useState, useTransition } from "react";

import { discardSession, finishSession } from "@/app/(app)/train/actions";
import { sessionLoad } from "@/lib/rules/workouts/session-load";
import type { FinishInput } from "@/lib/workouts/schema";
import { SESSION_NOTES_MAX } from "@/lib/workouts/constants";

import { RpePicker } from "./rpe-picker";

type FinishFormProps = {
  sessionId: string;
  /** duration for the load preview */
  durationSeconds: number;
  /** extra fields saved with the finish (timer config, active time, YouTube link) */
  extra?: Omit<FinishInput, "sessionId" | "rpe" | "notes">;
};

/** RPE, notes, load preview, then finish (or discard the session). */
export function FinishForm({
  sessionId,
  durationSeconds,
  extra,
}: FinishFormProps) {
  const [rpe, setRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const minutes = Math.round(durationSeconds / 60);

  function finish() {
    if (rpe === null) {
      setError("Pick how hard it was (RPE 1–10).");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await callAction(() =>
        finishSession({ sessionId, rpe, notes, ...extra }),
      );
      if (!result.ok) setError(result.error);
    });
  }

  function discard() {
    if (!window.confirm("Discard this workout? Its sets will be deleted."))
      return;
    startTransition(async () => {
      const result = await callAction(() => discardSession(sessionId));
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-3.5">
      <RpePicker value={rpe} onChange={setRpe} />
      <p className="text-xs text-muted-foreground">
        {rpe === null
          ? `${minutes} min · pick an RPE to see the session load`
          : `${rpe} × ${minutes} min = load ${sessionLoad({ rpe, durationSeconds })}`}
      </p>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-foreground-soft">
        Notes (optional)
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={SESSION_NOTES_MAX}
          rows={2}
          className="rounded-button border border-track bg-background p-3 text-base font-normal text-foreground focus:border-primary focus:outline-none"
        />
      </label>
      <p
        role="status"
        aria-live="polite"
        className="text-sm text-destructive empty:hidden"
      >
        {error ?? ""}
      </p>
      <button
        type="button"
        onClick={finish}
        disabled={pending}
        className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground disabled:opacity-60"
      >
        {pending ? "SAVING…" : "FINISH WORKOUT"}
      </button>
      <button
        type="button"
        onClick={discard}
        disabled={pending}
        className="h-11 text-sm font-semibold text-muted-foreground"
      >
        Discard workout
      </button>
    </div>
  );
}
