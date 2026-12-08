import type {
  Family,
  SwapReason,
  WeeklyTargets,
} from "@/lib/rules/planning/types";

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

export const SWAP_REASON_LABELS: Record<SwapReason, string> = {
  gym_busy: "Gym too busy",
  at_home: "Training at home",
  low_energy: "Low energy",
  short_on_time: "Short on time",
};

/** The verdict's internal value stays "bad"; the screen never says so. */
export const VERDICT_LABELS = {
  ok: "Looks good",
  ok_with_change: "OK with one change",
  bad: "Not recommended",
} as const;
