import type { SessionType } from "@/lib/workouts/constants";

export type DayPlan = {
  id: string;
  type: SessionType | null;
  status: "planned" | "skipped" | "moved";
};

/**
 * The plan a session moved to a day counts for: that day's planned session of the same
 * type, unless another finished session already did it. Null otherwise (the session
 * then just counts toward the week).
 */
export function planToLink(input: {
  sessionType: SessionType;
  dayPlans: readonly DayPlan[];
  /** plans already linked to another finished session */
  linkedPlanIds: ReadonlySet<string>;
}): string | null {
  const plan = input.dayPlans.find(
    (p) =>
      p.status === "planned" &&
      p.type === input.sessionType &&
      !input.linkedPlanIds.has(p.id),
  );
  return plan?.id ?? null;
}
