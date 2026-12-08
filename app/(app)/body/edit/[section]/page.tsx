import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ProfileSectionForm } from "@/components/profile/profile-section-form";
import { requireAppUser } from "@/lib/auth/session";
import { getGoalProfile } from "@/lib/profile/queries";
import { PROFILE_SECTIONS } from "@/lib/profile/schema";

import { saveProfileEdit } from "../../actions";

export const metadata: Metadata = { title: "Edit goals · Health" };

export default async function EditSectionPage({
  params,
}: PageProps<"/body/edit/[section]">) {
  const { section: raw } = await params;
  const section = PROFILE_SECTIONS.find((s) => s === raw);
  if (!section) notFound();
  const user = await requireAppUser();
  const profile = await getGoalProfile(user.id);
  return (
    <ProfileSectionForm
      section={section}
      action={saveProfileEdit.bind(null, section)}
      profile={profile}
      weightKg={null}
      withWeight={false}
      frame={{ kind: "edit" }}
    />
  );
}
