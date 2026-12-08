"use client";

import { callAction } from "@/lib/workouts/call-action";
import { useState, useTransition } from "react";

import { startSession } from "@/app/(app)/train/actions";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";

const DESCRIPTIONS: Record<SessionType, string> = {
  gym: "Sets × reps × weight",
  kettlebell: "Intervals, 10 × 0:40",
  boxing: "Rounds, 6 × 3:00",
  conditioning: "Intervals, 8 × 0:30",
  mobility: "Stopwatch",
  youtube: "Video + stopwatch",
};

export function StartSession({ types }: { types: readonly SessionType[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [starting, setStarting] = useState<SessionType | null>(null);

  function start(type: SessionType) {
    setError(null);
    setStarting(type);
    startTransition(async () => {
      const result = await callAction(() => startSession(type));
      if (!result.ok) setError(result.error);
      setStarting(null);
    });
  }

  return (
    <section aria-labelledby="start-heading" className="flex flex-col gap-2.5">
      <h2
        id="start-heading"
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
      >
        START A WORKOUT
      </h2>
      <div className="grid grid-cols-2 gap-2">
        {types.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => start(type)}
            disabled={pending}
            className="flex min-h-20 flex-col items-start justify-between rounded-[18px] bg-surface p-3.5 text-left disabled:opacity-60"
          >
            <span className="font-display text-2xl leading-none font-extrabold uppercase">
              {starting === type ? "Starting…" : SESSION_LABELS[type]}
            </span>
            <span className="text-xs text-muted-foreground">
              {DESCRIPTIONS[type]}
            </span>
          </button>
        ))}
      </div>
      <p
        role="status"
        aria-live="polite"
        className="text-sm text-destructive empty:hidden"
      >
        {error ?? ""}
      </p>
    </section>
  );
}
