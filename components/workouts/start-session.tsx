"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { startSession } from "@/app/(app)/train/actions";
import { GymPicker } from "@/components/workouts/gym-picker";
import { callAction } from "@/lib/workouts/call-action";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";
import { type GymChoices, hasGymChoices } from "@/lib/workouts/gym-choices";

const tile =
  "flex min-h-20 flex-col items-start justify-between rounded-[18px] bg-surface p-4 text-left disabled:opacity-60";

const DESCRIPTIONS: Record<SessionType, string> = {
  gym: "Sets × reps × weight",
  kettlebell: "Intervals, 10 × 0:40",
  boxing: "Rounds, 6 × 3:00",
  conditioning: "Intervals, 8 × 0:30",
  mobility: "Stopwatch",
  youtube: "Video + stopwatch",
  follow_along: "Yoga, stretching, mobility",
};

export function StartSession({
  types,
  gymChoices,
}: {
  types: readonly SessionType[];
  gymChoices: GymChoices;
}) {
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const pickGym = hasGymChoices(gymChoices);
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
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
        {types.map((type) => {
          const content = (
            <>
              <span className="font-display text-2xl leading-none font-extrabold uppercase">
                {starting === type ? "Starting…" : SESSION_LABELS[type]}
              </span>
              <span className="text-xs text-muted-foreground">
                {DESCRIPTIONS[type]}
              </span>
            </>
          );
          // A follow-along starts from a video: pick one first. A timer or stopwatch
          // opens as a draft (nothing saved until Start).
          const href =
            type === "follow_along"
              ? "/train/follow-along"
              : type === "gym"
                ? null
                : `/train/new/${type}`;
          return href ? (
            <Link key={type} href={href} className={tile}>
              {content}
            </Link>
          ) : (
            <button
              key={type}
              type="button"
              // Gym asks what to start from, unless there's nothing to pick.
              onClick={() =>
                type === "gym" && pickGym ? setPicking(true) : start(type)
              }
              aria-haspopup={type === "gym" && pickGym ? "dialog" : undefined}
              disabled={pending}
              className={tile}
            >
              {content}
            </button>
          );
        })}
      </div>
      <p
        role="status"
        aria-live="polite"
        className="text-sm text-destructive empty:hidden"
      >
        {error ?? ""}
      </p>
      {pickGym ? (
        <GymPicker
          open={picking}
          onClose={() => setPicking(false)}
          choices={gymChoices}
        />
      ) : null}
    </section>
  );
}
