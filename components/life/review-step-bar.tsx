"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { markReviewStepDone } from "@/app/(app)/life/review/actions";
import { REVIEW_STEP_INFO } from "@/lib/life/review-steps";
import {
  isReviewStep,
  REVIEW_STEPS,
  type ReviewStep,
} from "@/lib/rules/gtd/review-steps";

// The step opened from the review, kept for this tab: links inside a list (Process the
// inbox, open a project, Show more) drop `?review`, and the bar should stay.
const STORAGE_KEY = "life-review-step";
let remembered: ReviewStep | null | undefined;
const listeners = new Set<() => void>();

function readRemembered(): ReviewStep | null {
  if (remembered === undefined) {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    remembered = isReviewStep(stored) ? stored : null;
  }
  return remembered;
}

function remember(step: ReviewStep | null) {
  remembered = step;
  if (step) window.sessionStorage.setItem(STORAGE_KEY, step);
  else window.sessionStorage.removeItem(STORAGE_KEY);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Steps whose work goes on below their list (processing the inbox, a project's page). */
const WITH_SUBPAGES: readonly ReviewStep[] = ["inbox", "projects"];

function isStepPage(step: ReviewStep, pathname: string): boolean {
  const { path } = REVIEW_STEP_INFO[step];
  if (path === null) return false;
  return (
    pathname === path ||
    (WITH_SUBPAGES.includes(step) && pathname.startsWith(`${path}/`))
  );
}

/**
 * The weekly review's bar on top of a step's list (opened with `?review=<step>`): mark the
 * step done and go back to the review, or go back without marking it. Leaving the
 * step's pages forgets the step.
 */
export function ReviewStepBar() {
  const pathname = usePathname();
  const param = useSearchParams().get("review");
  const stored = useSyncExternalStore(subscribe, readRemembered, () => null);
  const step = isReviewStep(param) ? param : stored;
  const onStep = step !== null && isStepPage(step, pathname);

  useEffect(() => {
    if (onStep && step !== stored) remember(step);
    else if (!onStep && stored !== null) remember(null);
  }, [onStep, step, stored]);

  if (!onStep) return null;
  return <StepBar key={step} step={step} />;
}

function StepBar({ step }: { step: ReviewStep }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const number = REVIEW_STEPS.indexOf(step) + 1;

  function markDone() {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      // On success the action redirects to the review, so this only returns on failure.
      const result = await markReviewStepDone(step);
      if (!result.ok) setError(result.error);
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
