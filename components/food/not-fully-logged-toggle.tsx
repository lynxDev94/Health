"use client";

import { useOptimistic, useTransition } from "react";
import { useState } from "react";

import { callAction } from "@/lib/workouts/call-action";
import { setNotFullyLogged } from "@/app/(app)/food/actions";

/** Leaves a day out of the weekly averages (a day you didn't log everything). */
export function NotFullyLoggedToggle({
  date,
  checked,
}: {
  date: string;
  checked: boolean;
}) {
  const [optimistic, setOptimistic] = useOptimistic(checked);
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-11 items-center gap-3 rounded-[14px] bg-surface px-3.5 py-2 text-sm">
        <input
          type="checkbox"
          checked={optimistic}
          onChange={(event) => {
            const next = event.target.checked;
            setError(null);
            startTransition(async () => {
              setOptimistic(next);
              const result = await callAction(() =>
                setNotFullyLogged(date, next),
              );
              if (!result.ok) setError(result.error);
            });
          }}
          className="size-5 shrink-0 accent-primary"
        />
        <span>
          <span className="font-semibold">Not fully logged</span>
          <span className="block text-xs text-muted-foreground">
            Leave this day out of weekly averages.
          </span>
        </span>
      </label>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
