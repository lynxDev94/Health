"use client";

import { TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";

import { finishSession } from "@/app/(app)/train/actions";
import {
  MAX_SESSION_SECONDS,
  finishTimes,
  guessEndMs,
  isLongSession,
} from "@/lib/rules/workouts/finish-time";
import { sessionLoad } from "@/lib/rules/workouts/session-load";
import { loadText } from "@/lib/workouts/effort";
import { callAction } from "@/lib/workouts/call-action";
import {
  FINISH_TIME_ERRORS,
  SESSION_NOTES_MAX,
} from "@/lib/workouts/constants";
import {
  formatHoursMinutes,
  fromLocalInputValue,
  toLocalInputValue,
} from "@/lib/workouts/format";
import type { FinishInput } from "@/lib/workouts/schema";

import { RpePicker } from "./rpe-picker";
import { useDiscardSession } from "./use-discard-session";

type FinishFormProps = {
  sessionId: string;
  /** ISO start time from the database */
  startedAt: string;
  /** when the latest completed set was added, epoch ms (gym sessions) */
  lastSetMs?: number;
  /** extra fields saved with the finish (timer config, active time, YouTube link) */
  extra?: Omit<FinishInput, "sessionId" | "rpe" | "notes" | "endedAt">;
};

const SET_TIME = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** How hard (RPE), notes, load preview, then finish (or discard the session). */
export function FinishForm({
  sessionId,
  startedAt,
  lastSetMs,
  extra,
}: FinishFormProps) {
  const startedAtMs = Date.parse(startedAt);
  // Read once when the form opens: the preview shouldn't tick.
  const [openedAt] = useState(() => Date.now());
  const activeSeconds =
    extra?.activeSeconds === undefined
      ? undefined
      : Math.min(extra.activeSeconds, MAX_SESSION_SECONDS);
  const [confirmEnd, setConfirmEnd] = useState(() =>
    isLongSession(startedAtMs, openedAt),
  );
  const [endValue, setEndValue] = useState(() =>
    toLocalInputValue(
      guessEndMs({ startedAtMs, nowMs: openedAt, activeSeconds, lastSetMs }),
    ),
  );
  const [rpe, setRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, startTransition] = useTransition();
  const { discard, discarding } = useDiscardSession(sessionId, setError);
  // Finish and discard exclude each other: never both in flight.
  const pending = saving || discarding;

  const confirmedEndMs = confirmEnd ? fromLocalInputValue(endValue) : undefined;
  const times = finishTimes({
    startedAtMs,
    nowMs: openedAt,
    activeSeconds,
    confirmedEndMs,
  });
  const durationSeconds = times.ok ? times.durationSeconds : 0;
  const minutes = Math.round(durationSeconds / 60);

  function finish() {
    if (rpe === null) {
      setError("Pick how hard it was (1–10).");
      return;
    }
    if (!times.ok) {
      setError(FINISH_TIME_ERRORS[times.reason]);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await callAction(() =>
        finishSession({
          sessionId,
          rpe,
          notes,
          ...extra,
          activeSeconds,
          endedAt:
            confirmedEndMs === undefined
              ? undefined
              : new Date(confirmedEndMs).toISOString(),
        }),
      );
      if (result.ok) return;
      // Crossed 4 hours while the form was open: ask now.
      if (result.error === FINISH_TIME_ERRORS["confirm-end"]) {
        setConfirmEnd(true);
      }
      setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-3.5">
      {confirmEnd ? (
        <EndTimeField
          openFor={formatHoursMinutes(openedAt - startedAtMs)}
          value={endValue}
          min={toLocalInputValue(startedAtMs)}
          max={toLocalInputValue(openedAt)}
          suggestion={
            lastSetMs === undefined
              ? null
              : `Your last completed set was added ${SET_TIME.format(lastSetMs)}.`
          }
          onChange={(value) => {
            setEndValue(value);
            setError(null);
          }}
        />
      ) : null}
      <RpePicker value={rpe} onChange={setRpe} />
      <p className="text-xs text-muted-foreground">
        {rpe === null
          ? `${minutes} min · pick how hard it was to see the training load`
          : loadText(sessionLoad({ rpe, durationSeconds }), minutes, rpe)}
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
        {saving ? "SAVING…" : "FINISH WORKOUT"}
      </button>
      <button
        type="button"
        onClick={discard}
        disabled={pending}
        className="h-11 text-sm font-semibold text-muted-foreground disabled:opacity-60"
      >
        {discarding ? "Discarding…" : "Discard workout"}
      </button>
    </div>
  );
}

function EndTimeField({
  openFor,
  value,
  min,
  max,
  suggestion,
  onChange,
}: {
  openFor: string;
  value: string;
  min: string;
  max: string;
  suggestion: string | null;
  onChange: (value: string) => void;
}) {
  return (
    <section
      aria-labelledby="end-time-heading"
      className="flex flex-col gap-2 rounded-2xl bg-surface p-4"
    >
      <h3
        id="end-time-heading"
        className="flex items-center gap-1.5 text-sm font-semibold"
      >
        <TriangleAlert
          size={16}
          className="text-primary-text"
          aria-hidden="true"
        />
        Open for {openFor}
      </h3>
      <p className="text-xs text-muted-foreground">
        This session was probably left running. When did you stop training?
        {suggestion ? ` ${suggestion}` : ""}
      </p>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-foreground-soft">
        Finished at
        <input
          type="datetime-local"
          value={value}
          min={min}
          max={max}
          step={60}
          required
          onChange={(e) => onChange(e.target.value)}
          className="h-12 rounded-button border border-track bg-background px-3 text-base font-normal text-foreground focus:border-primary focus:outline-none"
        />
      </label>
    </section>
  );
}
