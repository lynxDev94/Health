"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";

import { setReviewStep } from "@/app/(app)/life/review/actions";
import { openCaptureSheet } from "@/components/life/capture-sheet";
import { showUndoToast } from "@/components/ui/undo-toast";

/** Brain dump's row: opens the capture sheet right here, as often as needed. */
export function BrainDumpButton({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={openCaptureSheet} className={className}>
      {children}
    </button>
  );
}

/** The last step: marks the brain dump done, which completes the review; Undo reopens it. */
export function FinishReviewButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function finish() {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await setReviewStep("brain_dump", true);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
      showUndoToast("Weekly review done", async () => {
        const undone = await setReviewStep("brain_dump", false);
        router.refresh();
        return undone;
      });
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={finish}
        // Not `disabled`: that would drop keyboard focus to the page.
        aria-disabled={pending || undefined}
        className="h-13 rounded-2xl bg-primary px-4 text-base font-bold text-primary-foreground aria-disabled:opacity-70"
      >
        {pending ? "Saving…" : "Finish review"}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
