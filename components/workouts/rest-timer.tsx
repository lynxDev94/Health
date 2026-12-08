"use client";

import { useEffect, useState } from "react";

import { REST_STEP_SECONDS } from "@/lib/workouts/constants";
import { formatCountdown } from "@/lib/workouts/format";

type RestTimerProps = {
  /** epoch ms when the rest ends */
  endsAt: number;
  onChange: (endsAt: number | null) => void;
  onFinished: () => void;
};

/** Counts down from timestamps, so a throttled background tab stays accurate. */
export function RestTimer({ endsAt, onChange, onFinished }: RestTimerProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const remaining = endsAt - now;
  useEffect(() => {
    if (remaining <= 0) onFinished();
  }, [remaining, onFinished]);

  const adjust = (seconds: number) =>
    onChange(Math.max(Date.now() + 1000, endsAt + seconds * 1000));

  return (
    <section
      aria-label="Rest timer"
      className="flex items-center gap-3 rounded-[18px] bg-surface p-3.5"
    >
      <div className="flex-1">
        <div className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
          REST
        </div>
        <div
          role="timer"
          aria-live="off"
          className="font-display text-[40px] leading-none font-extrabold text-primary-text tabular-nums"
        >
          {formatCountdown(Math.max(0, remaining))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => adjust(-REST_STEP_SECONDS)}
        aria-label={`${REST_STEP_SECONDS} seconds less rest`}
        className="h-11 w-13 rounded-xl border border-track text-[13px] font-semibold"
      >
        −{REST_STEP_SECONDS}
      </button>
      <button
        type="button"
        onClick={() => adjust(REST_STEP_SECONDS)}
        aria-label={`${REST_STEP_SECONDS} seconds more rest`}
        className="h-11 w-13 rounded-xl border border-track text-[13px] font-semibold"
      >
        +{REST_STEP_SECONDS}
      </button>
      <button
        type="button"
        onClick={() => onChange(null)}
        className="h-11 w-14 rounded-xl bg-inverse text-[13px] font-bold text-inverse-foreground"
      >
        Skip
      </button>
    </section>
  );
}
