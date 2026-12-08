import type { GoalProfile } from "./types";

export const ONBOARDING_STEPS = ["about", "goal", "training", "look"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function stepPath(step: OnboardingStep): string {
  return `/onboarding/${step}`;
}

/** The first step with a missing required answer, or null when all are set. */
export function firstIncompleteStep(
  profile: GoalProfile,
  hasWeighIn: boolean,
): OnboardingStep | null {
  if (
    profile.sex === null ||
    profile.birthYear === null ||
    profile.heightCm === null ||
    profile.activityLevel === null ||
    !hasWeighIn
  )
    return "about";
  if (profile.goalDirection === null || profile.goalWeightKg === null)
    return "goal";
  if (profile.trainingDays === null) return "training";
  return null;
}
