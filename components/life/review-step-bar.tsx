"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";

import { setReviewStep } from "@/app/(app)/life/review/actions";
import { REVIEW_STEP_INFO } from "@/lib/life/review-steps";
import {
  isReviewStep,
  REVIEW_STEPS,
  type ReviewStep,
} from "@/lib/rules/gtd/review-steps";

/**
 * The weekly review's bar on top of a step's list (`?review=<step>`): mark the step done
 * and go back to the review, or go back without marking it.
 */
export function ReviewStepBar() {
  const pathname = usePathname();
  const param = useSearchParams().get("review");
  if (!isReviewStep(param) || REVIEW_STEP_INFO[param].path !== pathname)
    return null;
  return <StepBar key={param} step={param} />;
}

function StepBar({ step }: { step: ReviewStep }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const number = REVIEW_STEPS.indexOf(step) + 1;

  function markDone() {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await setReviewStep(step, true);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push("/life/review");
    });
  }

  return (
    <section
      aria-label="Weekly review"
      className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 md:max-w-2xl"
    >
      <div>
        <p className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
          Weekly review · step {number} of {REVIEW_STEPS.length}
        </p>
        <p className="mt-0.5 text-[15px] font-semibold">
          {REVIEW_STEP_INFO[step].title}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/life/review"
          className="flex h-11 items-center justify-center rounded-full bg-muted px-3 text-sm font-semibold"
        >
          Back to review
        </Link>
        <button
          type="button"
          onClick={markDone}
          // Not `disabled`: that would drop keyboard focus to the page.
          aria-disabled={pending || undefined}
          className="h-11 rounded-full bg-primary px-3 text-sm font-bold text-primary-foreground aria-disabled:opacity-70"
        >
          {pending ? "Saving…" : "Mark step done"}
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
