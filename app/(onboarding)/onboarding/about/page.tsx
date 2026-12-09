import type { Metadata } from "next";

import { ProfileSectionForm } from "@/components/profile/profile-section-form";
import { requireSignedInUser } from "@/lib/auth/session";
import { reentryFor } from "@/lib/profile/onboarding";
import { userToday } from "@/lib/dates/user-today";
import { getGoalProfile, getLatestWeighIn } from "@/lib/profile/queries";

import { saveOnboardingStep } from "../actions";

export const metadata: Metadata = { title: "Getting started · Health" };

export default async function OnboardingAboutPage({
  searchParams,
}: PageProps<"/onboarding/about">) {
  const user = await requireSignedInUser();
  const reentry = reentryFor(user.onboardedAt, (await searchParams).from);
  const [profile, latest] = await Promise.all([
    getGoalProfile(user.id),
    getLatestWeighIn(user.id, userToday(user)),
  ]);
  return (
    <ProfileSectionForm
      section="about"
      action={saveOnboardingStep.bind(null, "about")}
      profile={profile}
      weightKg={latest?.weightKg ?? null}
      withWeight={true}
      frame={{
        kind: "onboarding",
        step: 1,
        backHref: null,
        reentry,
      }}
    />
  );
}
