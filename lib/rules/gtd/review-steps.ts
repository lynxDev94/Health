/** The weekly review's 7 steps, in order. No imports, so client components can use it. */
export const REVIEW_STEPS = [
  "inbox",
  "focus",
  "waiting",
  "scheduled",
  "projects",
  "someday",
  "brain_dump",
] as const;

export type ReviewStep = (typeof REVIEW_STEPS)[number];

export function isReviewStep(value: unknown): value is ReviewStep {
  return REVIEW_STEPS.some((step) => step === value);
}

/** The first step not done yet, in order; null once all are done. */
export function nextReviewStep(done: readonly string[]): ReviewStep | null {
  return REVIEW_STEPS.find((step) => !done.includes(step)) ?? null;
}
