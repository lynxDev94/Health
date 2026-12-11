"use client";

import { useOptimistic, useState, useTransition } from "react";

import { setCoachAccess } from "@/app/(app)/money/actions";
import { callAction } from "@/lib/workouts/call-action";

import { SwitchRow } from "./switch-row";

/**
 * "Include Money in coach reviews": off by default. When on, the coach may read per
 * category totals, limits and goal progress; never notes, shops or single expenses.
 */
export function CoachAccessSetting({ on: saved }: { on: boolean }) {
  const [, startTransition] = useTransition();
  const [on, setOn] = useOptimistic(saved);
  const [error, setError] = useState<string | null>(null);

  function save(value: boolean) {
    setError(null);
    startTransition(async () => {
      setOn(value);
      const result = await callAction(() => setCoachAccess(value));
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-2 py-3">
      <SwitchRow
        label="Include Money in coach reviews"
        hint="Totals per category, limits and goals only. Never notes, shops or single expenses."
        checked={on}
        onChange={save}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
