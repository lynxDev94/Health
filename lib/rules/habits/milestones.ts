import { z } from "zod";

export const MILESTONES = [1, 3, 7, 14, 30, 60, 90, 180, 365] as const;

const nextInputSchema = z.object({
  days: z.number().int().min(0),
  challengeDays: z.number().int().min(1).max(365).nullable().optional(),
});

export type NextMilestone = {
  milestone: number;
  remaining: number;
  /** Progress toward the milestone from day 0 (the design's 23 of 30 = 77%). */
  percent: number;
};

/** The next streak milestone above `days`; past a year, every further 365 days. */
export function nextMilestone(
  input: z.input<typeof nextInputSchema>,
): NextMilestone {
  const { days, challengeDays } = nextInputSchema.parse(input);
  const candidates = [
    ...MILESTONES,
    ...(challengeDays ? [challengeDays] : []),
  ].sort((a, b) => a - b);
  const milestone =
    candidates.find((m) => m > days) ?? (Math.floor(days / 365) + 1) * 365;
  return {
    milestone,
    remaining: milestone - days,
    percent: Math.min(99, Math.round((days / milestone) * 100)),
  };
}

const challengeInputSchema = z.object({
  daysCompleted: z.number().int().min(0),
  challengeDays: z.number().int().min(1).max(365),
});

export type ChallengeProgress = {
  day: number;
  total: number;
  percent: number;
  complete: boolean;
};

/** Progress through a fixed-length challenge (e.g. 30 days), from the current streak. */
export function challengeProgress(
  input: z.input<typeof challengeInputSchema>,
): ChallengeProgress {
  const { daysCompleted, challengeDays } = challengeInputSchema.parse(input);
  const day = Math.min(daysCompleted, challengeDays);
  return {
    day,
    total: challengeDays,
    percent: Math.floor((day / challengeDays) * 100),
    complete: daysCompleted >= challengeDays,
  };
}
