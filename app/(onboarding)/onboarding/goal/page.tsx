import type { Metadata } from "next";

import { ProfileSectionForm } from "@/components/profile/profile-section-form";
import { requireSignedInUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getGoalProfile, getLatestWeighIn } from "@/lib/profile/queries";

import { saveOnboardingStep } from "../actions";

export const metadata: Metadata = { title: "Getting started · Health" };

export default async function OnboardingGoalPage() {
  const user = await requireSignedInUser();
  const [profile, latest] = await Promise.all([
    getGoalProfile(user.id),
    getLatestWeighIn(user.id, userToday(user)),
  ]);
  return (
    <ProfileSectionForm
      section="goal"
      action={saveOnboardingStep.bind(null, "goal")}
      profile={profile}
      weightKg={latest?.weightKg ?? null}
      withWeight={false}
      frame={{ kind: "onboarding", step: 2, backHref: "/onboarding/about" }}
    />
  );
}
