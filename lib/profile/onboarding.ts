import { safeNextPath } from "@/lib/auth/safe-next-path";

import type { GoalProfile } from "./types";

export const ONBOARDING_STEPS = ["about", "goal", "training", "look"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function stepPath(
  step: OnboardingStep,
  returnTo: string | null = null,
): string {
  const query = returnTo ? `?from=${encodeURIComponent(returnTo)}` : "";
  return `/onboarding/${step}${query}`;
}

/** Where re-entered onboarding (already onboarded) closes and saves back to. */
export const DEFAULT_RETURN_PATH = "/settings";

/**
 * The page re-entered onboarding returns to: a same-origin path from `from`, never an
 * onboarding page (that would loop), else Settings.
 */
export function onboardingReturnPath(from: unknown): string {
  if (typeof from !== "string" || from === "") return DEFAULT_RETURN_PATH;
  const path = safeNextPath(from);
  if (path === "/" && from !== "/") return DEFAULT_RETURN_PATH;
  if (/^\/onboarding([/?#]|$)/.test(path)) return DEFAULT_RETURN_PATH;
  return path;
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

/** Re-entered onboarding (already onboarded): where Close and Save go back to. */
export type Reentry = { returnTo: string };

/** Close and Save for an already onboarded user (re-entered from Settings); else null. */
export function reentryFor(
  onboardedAt: string | null,
  from: unknown,
): Reentry | null {
  return onboardedAt ? { returnTo: onboardingReturnPath(from) } : null;
}
