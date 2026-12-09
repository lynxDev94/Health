import type { Metadata } from "next";

import { ReviewIcon } from "@/components/icons";
import { ComingSoon } from "@/components/life/coming-soon";
import { LifeHeader, LifeTitle } from "@/components/life/life-header";
import { requireAppUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Weekly review · Life" };

export default async function ReviewPage() {
  const user = await requireAppUser();
  return (
    <>
      <LifeHeader user={user} />
      <LifeTitle title="Weekly review" />
      <ComingSoon
        icon={<ReviewIcon size={24} />}
        title="The weekly review is coming"
      >
        Seven short steps each Sunday: empty the inbox, refresh Focus, check
        Waiting and Scheduled, review every project, skim Someday and get
        anything new out of your head.
      </ComingSoon>
    </>
  );
}
