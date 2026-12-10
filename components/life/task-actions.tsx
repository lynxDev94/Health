"use client";

import { ArrowRight } from "lucide-react";
import { useTransition } from "react";

import { moveTask, nudgeTask, setFollowUp } from "@/app/(app)/life/actions";
import { showUndoToast } from "@/components/ui/undo-toast";
import { LIST_LABELS } from "@/lib/life/constants";

/** Someday's "→ Next" (17e), with Undo. */
export function MoveToNextButton({
  taskId,
  title,
}: {
  taskId: string;
  title: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-label={`Make next: ${title}`}
      aria-disabled={pending || undefined}
      onClick={() => {
        // aria-disabled keeps focus but not clicks: a double tap must not run twice.
        if (pending) return;
        startTransition(async () => {
          const result = await moveTask(taskId, "next");
          if (result.ok)
            showUndoToast(`Moved to ${LIST_LABELS.next}: ${title}`, () =>
              moveTask(taskId, "someday"),
            );
        });
      }}
      className="flex h-11 shrink-0 items-center gap-1 rounded-full border border-track px-3 text-[13px] font-semibold"
    >
      <ArrowRight size={16} aria-hidden="true" />
      Next
    </button>
  );
}

/**
 * Waiting's "Nudge" (17c): opens the share sheet with a short follow-up message where
 * the phone has one, and moves the follow-up date on, with Undo.
 */
export function NudgeButton({
  taskId,
  title,
  waitingFor,
}: {
  taskId: string;
  title: string;
  waitingFor: string | null;
}) {
  const [pending, startTransition] = useTransition();

  function nudge() {
    // A second nudge would read the moved date and make Undo restore the wrong one.
    if (pending) return;
    if (typeof navigator.share === "function") {
      const greeting = waitingFor ? `Hi ${waitingFor}, ` : "Hi, ";
      // The share sheet is optional: cancelling it still counts as a nudge.
      void navigator
        .share({ text: `${greeting}any news on "${title}"?` })
        .catch(() => undefined);
    }
    startTransition(async () => {
      const result = await nudgeTask(taskId);
      if (result.ok)
        showUndoToast(`Nudged: ${title}`, () =>
          setFollowUp(taskId, result.previous),
        );
    });
  }

  return (
    <button
      type="button"
      onClick={nudge}
      aria-disabled={pending || undefined}
      aria-label={`Nudge: ${title}`}
      className="h-11 shrink-0 rounded-full bg-primary px-4 text-[13px] font-bold text-primary-foreground"
    >
      Nudge
    </button>
  );
}
