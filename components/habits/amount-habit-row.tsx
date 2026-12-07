"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { addHabitAmount } from "@/app/(app)/habits/actions";
import { ProgressBar } from "@/components/ui/progress-bar";
import { formatNumber } from "@/lib/format-number";
import { percentOf } from "@/lib/rules/progress";

type AmountHabitRowProps = {
  habitId: string;
  name: string;
  value: number;
  target: number;
  step: number;
  unit: string | null;
  detail: string;
};

/** Amount habit: "+" adds the habit's step, shown optimistically. */
export function AmountHabitRow({
  habitId,
  name,
  value,
  target,
  step,
  unit,
  detail,
}: AmountHabitRowProps) {
  const [optimisticValue, addOptimistic] = useOptimistic(
    value,
    (current: number, delta: number) => current + delta,
  );
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const stepLabel = `${formatNumber(step)}${unit ? ` ${unit}` : ""}`;

  function add() {
    setError(null);
    startTransition(async () => {
      addOptimistic(step);
      const result = await addHabitAmount(habitId);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="flex min-h-16 items-center gap-1.5 py-2">
      <button
        type="button"
        onClick={add}
        aria-label={`Add ${stepLabel} to ${name}`}
        className="flex size-11 shrink-0 items-center justify-center rounded-xl"
      >
        <span className="flex size-8 items-center justify-center rounded-[10px] border-2 border-border-strong text-foreground">
          <Plus size={14} strokeWidth={3} aria-hidden="true" />
        </span>
      </button>
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Link
            href={`/habits/${habitId}`}
            className="-my-3 inline-flex min-h-11 items-center text-[15px] font-semibold"
          >
            {name}
          </Link>
          <span className="text-[13px] text-muted-foreground">
            {formatNumber(optimisticValue)} / {formatNumber(target)}
            {unit ? ` ${unit}` : ""}
          </span>
        </div>
        <ProgressBar
          percent={percentOf(optimisticValue, target)}
          label={`${name} vs target`}
          tone={optimisticValue >= target ? "primary" : "foreground"}
        />
        <span className="text-xs text-muted-foreground">{error ?? detail}</span>
      </div>
      <span role="status" aria-live="polite" className="sr-only">
        {error ?? ""}
      </span>
    </div>
  );
}
