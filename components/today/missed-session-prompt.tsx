"use client";

import { X } from "lucide-react";
import { useState } from "react";

import {
  dismissMissed,
  logMissed,
  moveMissedToToday,
  skipMissed,
} from "@/app/(app)/calendar/missed-actions";
import { useAction } from "@/components/calendar/use-action";
import { RpePicker } from "@/components/workouts/rpe-picker";

export function MissedSessionPrompt({
  plannedId,
  label,
  dayName,
  defaultMinutes,
}: {
  plannedId: string;
  label: string;
  dayName: string;
  defaultMinutes: number | null;
}) {
  const { pending, error, run } = useAction();
  const [logging, setLogging] = useState(false);
  const [minutes, setMinutes] = useState(String(defaultMinutes ?? 45));
  const [rpe, setRpe] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);
  // Hidden at once; it comes back with the error if the save fails.
  if (hidden && !error) return null;

  const answer = (action: () => ReturnType<typeof skipMissed>) => {
    setHidden(true);
    run(action);
  };
  const button =
    "min-h-11 rounded-full border border-track px-3.5 text-[13px] font-semibold disabled:opacity-50";

  return (
    <section
      aria-labelledby="missed-heading"
      className="flex flex-col gap-2.5 rounded-card border border-track bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id="missed-heading" className="text-[15px] font-semibold">
          You missed {label} on {dayName}
        </h2>
        <button
          type="button"
          aria-label="Close, don't ask again"
          disabled={pending}
          onClick={() => answer(() => dismissMissed(plannedId))}
          className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {logging ? (
        <form
          aria-label={`Log ${dayName}'s session`}
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (rpe === null) return;
            answer(() =>
              logMissed({ plannedId, durationMinutes: Number(minutes), rpe }),
            );
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Duration (minutes)
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={360}
              required
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className="h-12 rounded-xl border border-track bg-background px-3 text-base font-normal"
            />
          </label>
          <RpePicker value={rpe} onChange={setRpe} />
          <button
            type="submit"
            disabled={pending || rpe === null}
            className="h-13 rounded-button bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
          >
            {pending ? "Saving…" : "SAVE WORKOUT"}
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => answer(() => moveMissedToToday(plannedId))}
            className="min-h-11 rounded-full bg-primary px-3.5 text-[13px] font-bold text-primary-foreground disabled:opacity-50"
          >
            Move to today
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => answer(() => skipMissed(plannedId))}
            className={button}
          >
            Skip it
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setLogging(true)}
            className={button}
          >
            I did it, log it
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
