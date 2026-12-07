import type { HabitView } from "@/lib/habits/view-model";
import { cn } from "@/lib/utils";

import { AmountRow, HabitText } from "./daily-habit-list";
import { HabitCheckButton } from "./habit-check-button";
import { SectionLabel } from "./section-label";

export function WeeklyHabitList({ habits }: { habits: readonly HabitView[] }) {
  if (habits.length === 0) return null;
  return (
    <section aria-labelledby="weekly-heading" className="flex flex-col gap-2">
      <SectionLabel id="weekly-heading">WEEKLY</SectionLabel>
      <ul className="divide-y divide-border rounded-[18px] bg-surface px-3.5 py-0.5">
        {habits.map((view) =>
          view.habit.type === "amount" ? (
            <li key={view.habit.id}>
              <AmountRow view={view} />
            </li>
          ) : (
            <li
              key={view.habit.id}
              className="flex min-h-[58px] items-center gap-1.5 py-1"
            >
              <HabitCheckButton
                habitId={view.habit.id}
                name={view.habit.name}
                done={view.doneToday}
              />
              <HabitText view={view} />
              {view.week ? (
                <TargetDots done={view.week.done} target={view.week.target} />
              ) : null}
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function TargetDots({ done, target }: { done: number; target: number }) {
  return (
    <span
      role="img"
      aria-label={`${done} of ${target} this week`}
      className="flex gap-1"
    >
      {Array.from({ length: target }, (_, i) => (
        <span
          key={i}
          className={cn(
            "size-[22px] rounded-md",
            i < done ? "bg-primary" : "border-2 border-border-strong",
          )}
        />
      ))}
    </span>
  );
}
