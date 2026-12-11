"use client";

import { Receipt } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";

import { billForTask, deleteBill } from "@/app/(app)/money/bills/actions";
import type { BillPrompt } from "@/lib/money/bill-queries";
import { cn } from "@/lib/utils";

/**
 * The task sheet's "This is a bill": on opens New bill for this task (its tick then asks
 * "How much?"); off deletes the bill and keeps the task as a plain one.
 */
export function TaskBillSwitch({
  taskId,
  onLeave,
}: {
  taskId: string;
  /** closes the sheet before New bill opens */
  onLeave: () => void;
}) {
  const id = useId();
  const router = useRouter();
  // undefined while loading
  const [bill, setBill] = useState<BillPrompt | null | undefined>(undefined);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let current = true;
    billForTask(taskId)
      .then((found) => {
        if (current) setBill(found);
      })
      .catch(() => {
        if (current) setBill(null);
      });
    return () => {
      current = false;
    };
  }, [taskId]);

  function toggle() {
    if (bill === undefined || pending) return;
    if (bill === null) {
      onLeave();
      router.push(`/money/bills/new?task=${taskId}`);
      return;
    }
    setConfirming(true);
  }

  function stop() {
    if (!bill) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteBill(bill.billId, false);
      if (result.ok) {
        setBill(null);
        setConfirming(false);
      } else setError(result.error);
    });
  }

  const on = Boolean(bill);
  return (
    <div className="flex flex-col gap-2 rounded-[14px] bg-muted px-3.5 py-1.5">
      <div className="flex min-h-11 items-center gap-3">
        <Receipt
          size={20}
          aria-hidden="true"
          className="shrink-0 text-primary-text"
        />
        <span id={`${id}-label`} className="flex-1 text-[15px] font-semibold">
          This is a bill
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-hint`}
          aria-busy={bill === undefined || undefined}
          onClick={toggle}
          className="flex h-11 w-15 items-center"
        >
          <span
            className={cn(
              "flex h-7.5 w-13 items-center rounded-full p-0.75 transition-colors",
              on ? "justify-end bg-primary" : "bg-track",
              bill === undefined && "opacity-50",
            )}
          >
            <span className="size-6 rounded-full bg-foreground" />
          </span>
        </button>
      </div>
      <p id={`${id}-hint`} className="pb-1.5 text-xs text-muted-foreground">
        {on
          ? "Ticking it asks how much and logs the expense in Money."
          : "Turn on to log what you pay in Money when you tick it."}
      </p>
      {confirming ? (
        <div className="flex flex-col gap-2 pb-2">
          <p className="text-sm">
            Stop treating it as a bill? The bill is deleted; the task stays.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={stop}
              disabled={pending}
              className="h-11 flex-1 rounded-button bg-inverse font-semibold text-inverse-foreground disabled:opacity-60"
            >
              Stop
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="h-11 flex-1 rounded-button border border-track font-semibold"
            >
              Keep bill
            </button>
          </div>
          {error ? (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
