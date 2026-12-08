"use client";

import { useState, useTransition } from "react";

import { logSessionManually } from "@/app/(app)/train/actions";
import { sessionLoad } from "@/lib/rules/workouts/session-load";
import { loadText } from "@/lib/workouts/effort";
import { callAction } from "@/lib/workouts/call-action";
import {
  MANUAL_MAX_MINUTES,
  SESSION_NOTES_MAX,
} from "@/lib/workouts/constants";

import { RpePicker } from "./rpe-picker";

type ManualLogFormProps = {
  sessionId: string;
  /** stopwatch sessions: checks the YouTube link field; returns an error or the link */
  youtubeLink?: () => { ok: true; url: string } | { ok: false; error: string };
  /** prefilled minutes (a follow-along: the video's length) */
  initialMinutes?: number;
  onCancel: () => void;
  cancelLabel?: string;
};

/** Log a session done without the timer: minutes and RPE typed in by hand. */
export function ManualLogForm({
  sessionId,
  youtubeLink,
  initialMinutes,
  onCancel,
  cancelLabel = "Back to the timer",
}: ManualLogFormProps) {
  const [minutesText, setMinutesText] = useState(
    initialMinutes === undefined ? "" : String(initialMinutes),
  );
  const [rpe, setRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const minutes = Number(minutesText.trim());
  const validMinutes =
    minutesText.trim() !== "" &&
    Number.isInteger(minutes) &&
    minutes >= 1 &&
    minutes <= MANUAL_MAX_MINUTES;

  function save() {
    if (!validMinutes) {
      setError(`Enter the minutes you trained (1–${MANUAL_MAX_MINUTES}).`);
      return;
    }
    if (rpe === null) {
      setError("Pick how hard it was (1–10).");
      return;
    }
    const link = youtubeLink?.();
    if (link && !link.ok) {
      setError(link.error);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await callAction(() =>
        logSessionManually({
          sessionId,
          durationMinutes: minutes,
          rpe,
          notes,
          youtubeUrl: link?.url,
        }),
      );
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <section
      aria-labelledby="manual-log-heading"
      className="flex flex-col gap-3.5 border-t border-border pt-3.5"
    >
      <div>
        <h2
          id="manual-log-heading"
          className="font-display text-2xl font-extrabold tracking-[0.04em] uppercase"
        >
          Log without timer
        </h2>
        <p className="text-sm text-muted-foreground">
          For a class or video you did without the app.
        </p>
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-foreground-soft">
        Duration (minutes)
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={minutesText}
          onChange={(e) => {
            setMinutesText(e.target.value);
            setError(null);
          }}
          placeholder="45"
          className="h-12 rounded-button border border-track bg-background px-3 text-base font-normal text-foreground focus:border-primary focus:outline-none"
        />
      </label>
      <RpePicker value={rpe} onChange={setRpe} />
      <p className="text-xs text-muted-foreground">
        {validMinutes && rpe !== null
          ? loadText(
              sessionLoad({ rpe, durationSeconds: minutes * 60 }),
              minutes,
              rpe,
            )
          : "Enter minutes and how hard it was to see the training load (minutes × effort)."}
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
        onClick={save}
        disabled={pending}
        className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground disabled:opacity-60"
      >
        {pending ? "SAVING…" : "SAVE WORKOUT"}
      </button>
      <button
        type="button"
        onClick={onCancel}
        disabled={pending}
        className="h-11 text-sm font-semibold text-muted-foreground"
      >
        {cancelLabel}
      </button>
    </section>
  );
}
