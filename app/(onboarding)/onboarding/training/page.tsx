import type { Metadata } from "next";

import { ProfileSectionForm } from "@/components/profile/profile-section-form";
import { requireSignedInUser } from "@/lib/auth/session";
import { reentryFor, stepPath } from "@/lib/profile/onboarding";
import { userToday } from "@/lib/dates/user-today";
import { getGoalProfile, getLatestWeighIn } from "@/lib/profile/queries";

import { saveOnboardingStep } from "../actions";

export const metadata: Metadata = { title: "Getting started · Health" };

export default async function OnboardingTrainingPage({
  searchParams,
}: PageProps<"/onboarding/training">) {
  const user = await requireSignedInUser();
  const reentry = reentryFor(user.onboardedAt, (await searchParams).from);
  const [profile, latest] = await Promise.all([
    getGoalProfile(user.id),
    getLatestWeighIn(user.id, userToday(user)),
  ]);
  return (
    <ProfileSectionForm
      section="training"
      action={saveOnboardingStep.bind(null, "training")}
      profile={profile}
      weightKg={latest?.weightKg ?? null}
      withWeight={false}
      frame={{
        kind: "onboarding",
        step: 3,
        backHref: stepPath("goal", reentry?.returnTo),
        reentry,
      }}
    />
  );
}
