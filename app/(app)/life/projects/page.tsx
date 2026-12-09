import type { Metadata } from "next";

import { FolderIcon } from "@/components/icons";
import { ComingSoon } from "@/components/life/coming-soon";
import { LifeHeader, LifeTitle } from "@/components/life/life-header";
import { requireAppUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Projects · Life" };

export default async function ProjectsPage() {
  const user = await requireAppUser();
  return (
    <>
      <LifeHeader user={user} />
      <LifeTitle title="Projects" />
      <ComingSoon icon={<FolderIcon size={24} />} title="Projects are coming">
        Group tasks by outcome, see each project&apos;s next actions, and spot
        the ones that have none.
      </ComingSoon>
    </>
  );
}
