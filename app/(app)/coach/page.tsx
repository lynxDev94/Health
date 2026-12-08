import type { Metadata } from "next";

import { ChatIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Coach · Health" };

/** Placeholder until the coach ships (Phase 4), so the nav's Coach link has a page. */
export default function CoachPage() {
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
          Coach is coming soon
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          You&apos;ll be able to ask about your training, food and habits, get a
          workout built from your plan and equipment, check a day swap, and read
          a short review of your week.
        </p>
      </section>
    </div>
  );
}
