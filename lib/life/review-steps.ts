import type { ReviewStep } from "@/lib/rules/gtd/review-steps";

/** Where each review step happens; brain dump opens the capture sheet instead. No runtime imports: the step bar is a client component. */
export const REVIEW_STEP_INFO: Record<
  ReviewStep,
  { title: string; path: string | null }
> = {
  inbox: { title: "Empty the inbox", path: "/life/lists/inbox" },
  focus: { title: "Clear Focus and pick fresh", path: "/life" },
  waiting: { title: "Check Waiting", path: "/life/lists/waiting" },
  scheduled: { title: "Look at Scheduled", path: "/life/lists/scheduled" },
  projects: { title: "Review every project", path: "/life/projects" },
  someday: { title: "Skim Someday", path: "/life/lists/someday" },
  brain_dump: { title: "Brain dump", path: null },
};

/** The step's list, with the review bar on top. */
export function reviewStepHref(step: ReviewStep): string | null {
  const { path } = REVIEW_STEP_INFO[step];
  return path === null ? null : `${path}?review=${step}`;
}
