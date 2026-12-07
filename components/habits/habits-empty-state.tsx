import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export function HabitsEmptyState() {
  return (
    <section className="flex flex-col items-start gap-3 rounded-card bg-surface p-5">
      <h2 className="font-display text-2xl font-bold tracking-[0.04em]">
        NO HABITS YET
      </h2>
      <p className="text-sm text-foreground-soft">
        Track something you want to do, an amount like steps or water, or
        something you want to avoid. Streaks start the day you add it.
      </p>
      <Link href="/habits/new" className={buttonVariants({ size: "sm" })}>
        Add your first habit
      </Link>
    </section>
  );
}
