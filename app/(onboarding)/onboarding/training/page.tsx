import type { Metadata } from "next";

import { ProfileSectionForm } from "@/components/profile/profile-section-form";
import { requireSignedInUser } from "@/lib/auth/session";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { getGoalProfile, getLatestWeighIn } from "@/lib/profile/queries";

import { saveOnboardingStep } from "../actions";

export const metadata: Metadata = { title: "Getting started · Health" };

export default async function OnboardingTrainingPage() {
  const user = await requireSignedInUser();
  const [profile, latest] = await Promise.all([
    getGoalProfile(user.id),
    getLatestWeighIn(user.id, todayInZone(user.timezone)),
  ]);
  return (
    <ProfileSectionForm
      section="training"
      action={saveOnboardingStep.bind(null, "training")}
      profile={profile}
      weightKg={latest?.weightKg ?? null}
      withWeight={false}
      frame={{ kind: "onboarding", step: 3, backHref: "/onboarding/goal" }}
    />
  );
}
