import type { Metadata } from "next";

import { LookForm } from "@/components/onboarding/look-form";
import { requireSignedInUser } from "@/lib/auth/session";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { paceText } from "@/lib/profile/pace-text";
import { getUserTargets } from "@/lib/profile/targets";

import { finishOnboarding } from "../actions";

export const metadata: Metadata = { title: "Getting started · Health" };

export default async function OnboardingLookPage() {
  const user = await requireSignedInUser();
  const { targets, profile } = await getUserTargets(
    user.id,
    todayInZone(user.timezone),
  );
  return (
    <LookForm
      action={finishOnboarding}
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
