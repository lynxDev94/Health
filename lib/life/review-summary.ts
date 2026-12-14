import type { ReviewCounts } from "@/lib/rules/gtd/review";
import type { ReviewStep } from "@/lib/rules/gtd/review-steps";

import { plural } from "./format";

/** The line under each review step: what's waiting there right now. */
export function reviewStepSummary(
  step: ReviewStep,
  counts: ReviewCounts,
): string {
  switch (step) {
    case "inbox":
      return counts.inbox === 0
        ? "All sorted"
        : `${plural(counts.inbox, "item")} to sort`;
    case "focus":
      return counts.focus === 0
        ? "Nothing on Focus · star what matters"
        : `${counts.focus} on Focus · unstar what you won’t do`;
    case "waiting":
      return counts.followUpDue === 0
        ? "Nothing to follow up today"
        : `${counts.followUpDue} to follow up today`;
    case "scheduled":
      return counts.scheduledSoon === 0
        ? "Nothing in the next 2 weeks"
        : `${counts.scheduledSoon} coming in the next 2 weeks`;
    case "projects":
      return projectsSummary(counts);
    case "someday":
      return counts.someday === 0
        ? "Empty"
        : `${plural(counts.someday, "item")} · anything to start?`;
    case "brain_dump":
      return "Anything new on your mind?";
  }
}

/** "3 active · each has a next action · 2 on Someday" */
function projectsSummary(counts: ReviewCounts): string {
  const active =
    counts.activeProjects === 0
      ? "No active projects"
      : counts.stuckProjects === 0
        ? `${counts.activeProjects} active · each has a next action`
        : `${counts.activeProjects} active · ${counts.stuckProjects} without a next action`;
  return counts.somedayProjects === 0
    ? active
    : `${active} · ${counts.somedayProjects} on Someday`;
}
