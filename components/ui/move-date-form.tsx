"use client";

import { useId, useState } from "react";

import { useAction } from "@/components/calendar/use-action";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { ActionOutcome } from "@/lib/workouts/call-action";

import { inputClass } from "./field";

/** A date picker limited to `min`…`max` that moves something to the picked day. */
export function MoveDateForm({
  label,
  date: current,
  min,
  max,
  move,
  onMoved,
}: {
  label: string;
  date: IsoDate;
  min: IsoDate;
  max: IsoDate;
  move: (date: IsoDate) => Promise<ActionOutcome>;
  /** after a successful move (e.g. to show the new day) */
  onMoved?: (date: IsoDate) => void;
}) {
  const id = useId();
  const [date, setDate] = useState(current);
  const [moved, setMoved] = useState<IsoDate | null>(null);
  const { pending, error, run } = useAction();

  return (
    <form
      aria-label={label}
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const picked = date;
        run(
          () => move(picked),
          () => {
            setMoved(picked);
            onMoved?.(picked);
          },
        );
      }}
    >
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        type="date"
        required
        min={min}
        max={max}
        value={date}
        onChange={(event) => {
          setMoved(null);
          setDate(event.target.value);
        }}
        className={inputClass}
      />
      <button
        type="submit"
        disabled={pending || date === current}
        className="h-12 rounded-button border border-track text-sm font-semibold disabled:opacity-50"
      >
        {pending ? "Moving…" : "Move"}
      </button>
      <p role="status" aria-live="polite" className="text-sm empty:hidden">
        {moved ? `Moved to ${dayLabel(moved)}` : ""}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** "Tue 8 Dec" (Intl only: keeps the date helpers' Zod out of the browser bundle). */
function dayLabel(date: IsoDate): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
