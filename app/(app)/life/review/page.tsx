import { Check, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { LifeHeader, LifeTitle } from "@/components/life/life-header";
import {
  BrainDumpButton,
  FinishReviewButton,
} from "@/components/life/review-actions";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { weekdayDate } from "@/lib/life/format";
import {
  getLifeProjects,
  getLifeReview,
  getOpenLifeTasks,
} from "@/lib/life/queries";
import { REVIEW_STEP_INFO, reviewStepHref } from "@/lib/life/review-steps";
import { reviewStepSummary } from "@/lib/life/review-summary";
import { reviewCounts, reviewWeekStart } from "@/lib/rules/gtd/review";
import {
  nextReviewStep,
  REVIEW_STEPS,
  type ReviewStep,
} from "@/lib/rules/gtd/review-steps";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Weekly review · Life" };

/**
 * The weekly review (20): 7 steps, each opening its list with a bar to mark it done.
 * A review done on Monday counts for the week that just ended.
 */
export default async function ReviewPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  const [openTasks, projects, review] = await Promise.all([
    getOpenLifeTasks(user.id),
    getLifeProjects(user.id),
    getLifeReview(user.id, reviewWeekStart(today)),
  ]);
  const counts = reviewCounts(openTasks, projects, today);
  const next = nextReviewStep(review.steps);
  const doneCount = review.steps.length;

  return (
    <>
      <LifeHeader user={user} />
      <div className="flex flex-col gap-4 md:max-w-2xl">
        <LifeTitle title="Weekly review" />
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-3 text-[13px]">
            <span className="text-muted-foreground">
              {weekdayDate(today)} · about 20 min
            </span>
            <span className="font-semibold">
              {doneCount} of {REVIEW_STEPS.length} steps
            </span>
          </div>
          <div aria-hidden="true" className="h-1.5 rounded-full bg-track">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(doneCount / REVIEW_STEPS.length) * 100}%` }}
            />
          </div>
        </div>
        <ol aria-label="Steps">
          {REVIEW_STEPS.map((step, index) => (
            <li key={step} className="border-b border-muted last:border-b-0">
              <StepRow
                step={step}
                number={index + 1}
                state={
                  review.steps.includes(step)
                    ? "done"
                    : step === next
                      ? "current"
                      : "todo"
                }
                summary={reviewStepSummary(step, counts)}
              />
            </li>
          ))}
        </ol>
        {next === null ? (
          <p className="rounded-[20px] bg-surface p-4 text-center font-display text-2xl font-extrabold uppercase">
            Review done
          </p>
        ) : next === "brain_dump" ? (
          <FinishReviewButton />
        ) : (
          <Link
            href={reviewStepHref(next) ?? "/life/review"}
            className="flex h-13 items-center justify-center rounded-2xl bg-primary px-4 text-base font-bold text-primary-foreground"
          >
            Continue: {REVIEW_STEP_INFO[next].title}
          </Link>
        )}
      </div>
    </>
  );
}

type StepState = "done" | "current" | "todo";

function StepRow({
  step,
  number,
  state,
  summary,
}: {
  step: ReviewStep;
  number: number;
  state: StepState;
  summary: string;
}) {
  const href = reviewStepHref(step);
  const className = cn(
    "flex min-h-15 w-full items-center gap-3.5 py-2 text-left",
    state === "done" ? "text-muted-foreground" : "text-foreground",
  );
  const content = (
    <>
      <StepMark number={number} state={state} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">
          {REVIEW_STEP_INFO[step].title}
          {state === "done" ? <span className="sr-only"> (done)</span> : null}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {summary}
        </span>
      </span>
      <ChevronRight
        size={16}
        aria-hidden="true"
        className="shrink-0 text-border-strong"
      />
    </>
  );
  return href === null ? (
    <BrainDumpButton className={className}>{content}</BrainDumpButton>
  ) : (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}

function StepMark({ number, state }: { number: number; state: StepState }) {
  if (state === "done")
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check size={16} strokeWidth={3} aria-hidden="true" />
      </span>
    );
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full font-display text-lg font-extrabold",
        state === "current"
          ? "border-2 border-primary text-primary-text"
          : "bg-muted text-muted-foreground",
      )}
    >
      {number}
    </span>
  );
}
