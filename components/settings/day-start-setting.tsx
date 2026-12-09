"use client";

import { useOptimistic, useState, useTransition } from "react";

import { saveDayStartHour } from "@/app/(app)/settings/actions";
import { inputClass } from "@/components/ui/field";
import { MAX_DAY_START_HOUR } from "@/lib/rules/dates/day-start-hours";
import { callAction } from "@/lib/workouts/call-action";

const HOURS = Array.from({ length: MAX_DAY_START_HOUR + 1 }, (_, hour) => hour);

/** The hour a new day starts: late-night meals and sessions count for the day before. */
export function DayStartSetting({ hour: saved }: { hour: number }) {
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [hour, setHour] = useOptimistic(saved);

  const save = (value: number) => {
    setError(null);
    startTransition(async () => {
      setHour(value);
      const result = await callAction(() => saveDayStartHour(value));
      if (!result.ok) setError(result.error);
    });
  };

  return (
    <div className="flex flex-col gap-2.5 border-t border-border py-3">
      <label htmlFor="day-start" className="text-[15px]">
        Day starts at
      </label>
      <select
        id="day-start"
        value={hour}
        onChange={(event) => save(Number(event.target.value))}
        className={inputClass}
      >
        {HOURS.map((value) => (
          <option key={value} value={value}>
            {`${String(value).padStart(2, "0")}:00`}
          </option>
        ))}
      </select>
      <p className="text-xs text-muted-foreground">
        Meals, workouts, habits and weigh-ins before this time count for the day
        before.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
