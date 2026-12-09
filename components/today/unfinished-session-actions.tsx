"use client";

import { useState, useTransition } from "react";

import {
  discardSession,
  logUnfinishedSession,
} from "@/app/(app)/train/actions";
import { RpePicker } from "@/components/workouts/rpe-picker";
import { Sheet } from "@/components/workouts/sheet";
import { callAction } from "@/lib/workouts/call-action";
import { MANUAL_MAX_MINUTES } from "@/lib/workouts/constants";

/**
 * "Log it" or "Discard" for a timer session left open over 12 hours. Log asks the
 * minutes (prefilled) and how hard; it counts for the day the session was started.
 */
export function UnfinishedSessionActions({
  sessionId,
  title,
  prefillMinutes,
  buttonClass,
  after,
}: {
  sessionId: string;
  /** where Discard lands: back on the page the card is on */
  after: "today" | "train";
  title: string;
  prefillMinutes: number;
  buttonClass: string;
}) {
  const [logging, setLogging] = useState(false);
  const [minutesText, setMinutesText] = useState(String(prefillMinutes));
  const [rpe, setRpe] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(
    action: () => Promise<{ ok: true } | { ok: false; error: string }>,
  ) {
    setError(null);
    startTransition(async () => {
      const result = await callAction(action);
      if (!result.ok) setError(result.error);
    });
  }

  function save() {
    const minutes = Number(minutesText.trim());
    if (
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > MANUAL_MAX_MINUTES
    ) {
      setError(`Enter the minutes you trained (1–${MANUAL_MAX_MINUTES}).`);
      return;
    }
    if (rpe === null) {
      setError("Pick how hard it was (1–10).");
      return;
    }
    run(() =>
      logUnfinishedSession({ sessionId, durationMinutes: minutes, rpe }, after),
    );
  }

  function discard() {
    if (!window.confirm("Discard this workout? Nothing from it is kept.")) {
      return;
    }
    run(() => discardSession(sessionId, after));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setLogging(true)}
          disabled={pending}
          aria-haspopup="dialog"
          className={buttonClass}
        >
          Log it
        </button>
        <button
          type="button"
          onClick={discard}
          disabled={pending}
          className="flex h-13 items-center justify-center rounded-button border-2 border-primary-foreground px-5 text-base font-semibold disabled:opacity-60"
        >
          {pending && !logging ? "Discarding…" : "Discard"}
        </button>
      </div>
      {!logging && error ? (
        <p role="alert" className="text-sm font-semibold">
          {error}
        </p>
      ) : null}
      <Sheet
        open={logging}
        onClose={() => {
          setLogging(false);
          setError(null);
        }}
        title={`Log ${title}`}
        subtitle="Counted for the day you started it."
      >
        <div className="flex flex-col gap-3.5">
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
              className="h-12 rounded-button border border-track bg-background px-3 text-base font-normal text-foreground focus:border-primary focus:outline-none"
            />
          </label>
          <RpePicker value={rpe} onChange={setRpe} />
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
        </div>
      </Sheet>
    </div>
  );
}
