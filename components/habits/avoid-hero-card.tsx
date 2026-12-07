import Link from "next/link";

import { ProgressBar } from "@/components/ui/progress-bar";
import type { HabitView } from "@/lib/habits/view-model";

import { SlipButton } from "./slip-button";

/** The first "avoid" habit as a big clean-days counter with the next milestone. */
export function AvoidHeroCard({ view }: { view: HabitView }) {
  if (!view.avoid) return null;
  const { days, milestone, challenge } = view.avoid;
  const label = challenge
    ? `Day ${challenge.day} of ${challenge.total}`
    : `Next milestone: ${milestone.milestone} days`;
  const remaining = challenge
    ? challenge.complete
      ? "Challenge done"
      : `${challenge.total - challenge.day} to go`
    : `${milestone.remaining} to go`;

  return (
    <section
      aria-labelledby="avoid-hero-heading"
      className="flex flex-col gap-2.5 rounded-card bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="avoid-hero-heading"
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
        >
          <Link
            href={`/habits/${view.habit.id}`}
            className="-my-3 inline-flex min-h-11 items-center"
          >
            Avoid · {view.habit.name}
          </Link>
        </h2>
        <SlipButton habitId={view.habit.id} slipToday={view.slipToday} />
      </div>
      <p className="font-display text-[54px] leading-[0.9] font-extrabold">
        {days}{" "}
        <span className="text-2xl text-primary-text">
          {days === 1 ? "DAY" : "DAYS"} CLEAN
        </span>
      </p>
      <div className="flex flex-col gap-1.5">
        <ProgressBar
          percent={challenge ? challenge.percent : milestone.percent}
          label={label}
          tone="primary"
        />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{label}</span>
          <span>{remaining}</span>
        </div>
      </div>
    </section>
  );
}
