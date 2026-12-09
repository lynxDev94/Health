import type { Metadata } from "next";

import { LookForm } from "@/components/onboarding/look-form";
import { requireSignedInUser } from "@/lib/auth/session";
import { reentryFor, stepPath } from "@/lib/profile/onboarding";
import { userToday } from "@/lib/dates/user-today";
import { paceText } from "@/lib/profile/pace-text";
import { getUserTargets } from "@/lib/profile/targets";

import { finishOnboarding } from "../actions";

export const metadata: Metadata = { title: "Getting started · Health" };

export default async function OnboardingLookPage({
  searchParams,
}: PageProps<"/onboarding/look">) {
  const user = await requireSignedInUser();
  const reentry = reentryFor(user.onboardedAt, (await searchParams).from);
  const { targets, profile } = await getUserTargets(user.id, userToday(user));
  return (
    <LookForm
      action={finishOnboarding}
      backHref={stepPath("training", reentry?.returnTo)}
      reentry={reentry}
      accent={profile.accent}
      colorMode={profile.colorMode}
      targets={
        targets && profile.goalDirection && profile.trainingDays
          ? {
              kcal: targets.kcal,
              proteinG: targets.proteinG,
              trainingDays: profile.trainingDays,
              paceText: paceText(profile.goalDirection, targets.paceKgPerWeek),
            }
          : null
      }
    />
  );
}
