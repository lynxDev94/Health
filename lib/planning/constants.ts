import type { Family, WeeklyTargets } from "@/lib/rules/planning/types";

export const DEFAULT_PROGRAM_NAME = "My plan";
export const MAX_PROGRAMS = 10;
/** Future weeks the calendar plans ahead (the database allows 120 days). */
export const MAX_WEEKS_AHEAD = 8;

export const DEFAULT_TARGETS: WeeklyTargets = {
  strength: 3,
  conditioning: 3,
  mobility: 1,
  load: 650,
  families: { push: 2, pull: 2, squat: 2, hinge: 2 },
};

export const FAMILY_LABELS: Record<Family, string> = {
  push: "Push",
  pull: "Pull",
  squat: "Squat",
  hinge: "Hinge",
};

/** Families as muscle groups in plain words: squat and hinge are both legs. */
export const MUSCLE_GROUP_LABELS: Record<Family, string> = {
  push: "Push",
  pull: "Pull",
  squat: "Legs (squat)",
  hinge: "Legs (hinge)",
};

/** The verdict's internal value stays "bad"; the screen never says so. */
export const VERDICT_LABELS = {
  ok: "Looks good",
  ok_with_change: "OK with one change",
  bad: "Not recommended",
} as const;
