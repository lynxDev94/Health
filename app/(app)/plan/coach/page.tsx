import type { Metadata } from "next";

import { ChatIcon } from "@/components/icons";
import { requireAppUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Coach · Plan" };

/** Placeholder until Plan gets a coach, so the nav's Coach link has a page. */
export default async function PlanCoachPage() {
  // Also sends the page elsewhere while Plan is off.
  await requireAppUser();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-[34px] leading-none font-extrabold tracking-[0.02em]">
        COACH
      </h1>
      <section className="flex flex-col items-start gap-3 rounded-card bg-surface p-4 md:max-w-2xl md:p-6">
        <span className="flex size-12 items-center justify-center rounded-full bg-muted text-primary-text">
          <ChatIcon size={24} />
        </span>
        <h2 className="font-display text-2xl font-extrabold uppercase">
          Coming later
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          A coach for your plans comes in a later update.
        </p>
      </section>
    </div>
  );
}
