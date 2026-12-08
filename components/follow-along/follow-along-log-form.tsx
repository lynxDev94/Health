"use client";

import { useState, useTransition } from "react";

import { logFollowAlong } from "@/app/(app)/train/actions";
import { RpePicker } from "@/components/workouts/rpe-picker";
import { sessionLoad } from "@/lib/rules/workouts/session-load";
import { callAction } from "@/lib/workouts/call-action";
import {
  MANUAL_MAX_MINUTES,
  SESSION_NOTES_MAX,
} from "@/lib/workouts/constants";
import { loadText } from "@/lib/workouts/effort";

type Props = {
  videoId: string;
  /** the time it played here; null asks for the minutes instead */
  playedSeconds: number | null;
  /** prefill for the minutes (the video's length) */
  initialMinutes?: number;
  /** before saving: forget the watched time; after a failed save: put it back */
  onSaving: (saving: boolean) => void;
  onBack: () => void;
};

const field =
  "rounded-button border border-track bg-background text-base font-normal text-foreground focus:border-primary focus:outline-none";

/** Done on a follow-along: how hard it was (and the minutes, if none played here). */
export function FollowAlongLogForm({
  videoId,
  playedSeconds,
  initialMinutes,
  onSaving,
  onBack,
}: Props) {
  const [minutesText, setMinutesText] = useState(
    initialMinutes === undefined ? "" : String(initialMinutes),
  );
  const [rpe, setRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const typed = Number(minutesText.trim());
  const minutes =
    playedSeconds !== null
      ? Math.max(1, Math.round(playedSeconds / 60))
      : minutesText.trim() !== "" &&
          Number.isInteger(typed) &&
          typed >= 1 &&
          typed <= MANUAL_MAX_MINUTES
        ? typed
        : null;

  function save() {
    if (minutes === null) {
      setError(
        `Enter the minutes you followed along (1–${MANUAL_MAX_MINUTES}).`,
      );
      return;
    }
    if (rpe === null) {
      setError("Pick how hard it was (1–10).");
      return;
    }
    setError(null);
    onSaving(true);
    startTransition(async () => {
      const result = await callAction(() =>
        logFollowAlong({
          videoId,
          logged:
            playedSeconds !== null
              ? { how: "played", seconds: playedSeconds }
              : { how: "entered", minutes },
          rpe,
          notes,
        }),
      );
      if (!result.ok) {
        onSaving(false);
        setError(result.error);
      }
    });
  }

  return (
    <section className="flex flex-col gap-3.5 border-t border-border pt-3.5">
      {playedSeconds !== null ? (
        <p className="text-sm text-foreground-soft">
          Logged as {minutes} min, the time it played here.
        </p>
      ) : (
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
            className={`h-12 px-3 ${field}`}
          />
        </label>
      )}
      <RpePicker value={rpe} onChange={setRpe} />
      <p className="text-xs text-muted-foreground">
        {minutes !== null && rpe !== null
          ? loadText(
              sessionLoad({ rpe, durationSeconds: minutes * 60 }),
              minutes,
              rpe,
            )
          : "Pick how hard it was to see the training load (minutes × effort)."}
      </p>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-foreground-soft">
        Notes (optional)
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={SESSION_NOTES_MAX}
          rows={2}
          className={`p-3 ${field}`}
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
        onClick={onBack}
        disabled={pending}
        className="h-11 text-sm font-semibold text-muted-foreground"
      >
        Back to the video
      </button>
    </section>
  );
}
