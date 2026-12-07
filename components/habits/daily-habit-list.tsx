import Link from "next/link";

import type { HabitView } from "@/lib/habits/view-model";
import { cn } from "@/lib/utils";

import { AmountHabitRow } from "./amount-habit-row";
import { HabitCheckButton } from "./habit-check-button";
import { SlipButton } from "./slip-button";
import { SectionLabel } from "./section-label";

export function DailyHabitList({ habits }: { habits: readonly HabitView[] }) {
  if (habits.length === 0) return null;
  return (
    <section aria-labelledby="daily-heading" className="flex flex-col gap-2">
      <SectionLabel id="daily-heading">DAILY</SectionLabel>
      <ul className="divide-y divide-border rounded-[18px] bg-surface px-3.5 py-0.5">
        {habits.map((view) => (
          <li key={view.habit.id}>
            <DailyHabitRow view={view} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function DailyHabitRow({ view }: { view: HabitView }) {
  const { habit } = view;

  if (habit.type === "amount") return <AmountRow view={view} />;

  if (habit.type === "avoid") {
    // Avoid habits beyond the hero card: clean-day count plus their own slip control.
    return (
      <div className="flex min-h-[58px] items-center gap-1.5 py-1">
        <span className="size-11 shrink-0" aria-hidden="true" />
        <HabitText view={view} />
        <SlipButton habitId={habit.id} slipToday={view.slipToday} />
      </div>
    );
  }

  return (
    <div className="flex min-h-[58px] items-center gap-1.5 py-1">
      <HabitCheckButton
        habitId={habit.id}
        name={habit.name}
        done={view.doneToday}
      />
      <HabitText view={view} />
    </div>
  );
}

/** Amount habits log with "+" whatever their frequency. */
export function AmountRow({ view }: { view: HabitView }) {
  const { habit, amount } = view;
  if (!amount || !habit.step) return null;
  return (
    <AmountHabitRow
      habitId={habit.id}
      name={habit.name}
      value={amount.value}
      target={amount.target}
      step={habit.step}
      unit={habit.unit}
      detail={view.detail}
    />
  );
}

export function HabitText({ view }: { view: HabitView }) {
  return (
    <div className="flex-1">
      <Link
        href={`/habits/${view.habit.id}`}
        className="-my-3 inline-flex min-h-11 items-center text-[15px] font-semibold"
      >
        {view.habit.name}
      </Link>
      <div
        className={cn(
          "text-xs",
          view.onStreak
            ? "font-semibold text-primary-text"
            : "text-muted-foreground",
        )}
      >
        {view.detail}
      </div>
    </div>
  );
}
