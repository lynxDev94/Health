"use client";

import { Check } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { completeTask, reopenTask } from "@/app/(app)/life/actions";
import { openBillPay } from "@/components/money/bill-pay";
import { showUndoToast } from "@/components/ui/undo-toast";
import { cn } from "@/lib/utils";

type CompleteTaskButtonProps = {
  taskId: string;
  title: string;
  /** "row": a ring in a list row; "card": the big ring on an accent top 3 card */
  variant?: "row" | "card";
  className?: string;
};

/**
 * Completes a task at once (it fills, then leaves the list when the page refreshes) and
 * offers Undo, like unticking a habit.
 */
export function CompleteTaskButton({
  taskId,
  title,
  variant = "row",
  className,
}: CompleteTaskButtonProps) {
  const [done, setDone] = useOptimistic(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function complete() {
    if (done) return;
    setError(null);
    startTransition(async () => {
      setDone(true);
      const result = await completeTask(taskId);
      if (!result.ok) {
        // A bill's task: "How much?" ticks it (the ring empties again meanwhile).
        if (result.bill) openBillPay(result.bill);
        else setError(result.error);
        return;
      }
      if (!result.changed) return;
      // The row leaves the list on refresh, so Undo reports its own failure (toast).
      showUndoToast(`Done: ${title}`, () => reopenTask(taskId, { undo: true }));
    });
  }

  return (
    <span className={cn("relative flex shrink-0", className)}>
      <button
        type="button"
        onClick={complete}
        // Not `disabled`: that would drop keyboard focus to the page.
        aria-disabled={done || undefined}
        aria-label={`Complete: ${title}`}
        className={cn(
          "flex items-center justify-center",
          variant === "card" ? "size-12" : "size-11",
        )}
      >
        <span
          className={cn(
            "flex items-center justify-center rounded-full border-2 transition-colors",
            variant === "card"
              ? "size-12 border-current"
              : "size-6 border-border-strong",
            done &&
              (variant === "card"
                ? "bg-primary-foreground text-primary"
                : "border-primary bg-primary text-primary-foreground"),
          )}
        >
          {done ? (
            <Check
              size={variant === "card" ? 22 : 14}
              strokeWidth={3}
              aria-hidden="true"
            />
          ) : null}
        </span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {error ?? ""}
      </span>
      {error ? (
        <span
          aria-hidden="true"
          className="absolute top-full left-0 text-[10px] font-semibold whitespace-nowrap text-destructive"
        >
          Not saved
        </span>
      ) : null}
    </span>
  );
}
