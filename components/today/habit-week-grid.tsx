import Link from "next/link";

import { HabitDayButton } from "@/components/habits/habit-day-button";
import {
  dayCellClass,
  dayStateLabel,
  ROW_CELL_CLASS,
} from "@/components/habits/habit-day-style";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { TodaySummary } from "@/lib/rules/habits/today-status";
import type { HabitView } from "@/lib/habits/view-model";
import { cn } from "@/lib/utils";

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

type HabitWeekGridProps = {
  habits: readonly HabitView[];
  summary: TodaySummary;
  today: IsoDate;
};

export function HabitWeekGrid({ habits, summary, today }: HabitWeekGridProps) {
  return (
    <section aria-labelledby="habits-heading" className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between">
        <h2
          id="habits-heading"
          className="font-display text-2xl font-bold tracking-[0.04em]"
        >
          HABITS THIS WEEK
        </h2>
        {habits.length > 0 ? (
          <span className="ml-auto text-sm text-muted-foreground">
            {summary.done} of {summary.due} done
          </span>
        ) : null}
        <Link
          href="/habits"
          aria-label="All habits"
          className="-mr-2 inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary-text"
        >
          All
        </Link>
      </div>
      {habits.length === 0 ? (
        <p className="rounded-card bg-surface p-4 text-sm text-foreground-soft">
          No habits yet.{" "}
          <Link
            href="/habits/new"
            className="font-semibold text-primary-text underline-offset-4 hover:underline"
          >
            Add your first habit
          </Link>
        </p>
      ) : (
        <>
          <div
            aria-hidden="true"
            className="grid grid-cols-[1fr_repeat(7,26px)] items-center gap-1.5 text-center text-[11px] text-muted-foreground"
          >
            <span />
            {DAY_LABELS.map((label, index) => (
              <span key={index}>{label}</span>
            ))}
          </div>
          <ul className="flex flex-col gap-2.5">
            {habits.map((view) => (
              <HabitRow key={view.habit.id} view={view} today={today} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Days of the last 7 can be tapped (26 px squares, a 32 × 44 px touch area each). */
function HabitRow({ view, today }: { view: HabitView; today: IsoDate }) {
  const { habit } = view;
  return (
    <li className="grid grid-cols-[1fr_repeat(7,26px)] items-center gap-1.5">
      <div className="min-w-0">
        <div className="truncate text-[15px] font-semibold">{habit.name}</div>
        <div
          className={cn(
            "truncate text-xs",
            view.onStreak
              ? "font-semibold text-primary-text"
              : "text-muted-foreground",
          )}
        >
          {view.detail}
        </div>
      </div>
      {view.weekCells.map((cell, index) => {
        const isToday = cell.date === today;
        const dayName = DAY_NAMES[index]!;
        return cell.toggled ? (
          <HabitDayButton
            key={cell.date}
            habitId={habit.id}
            name={habit.name}
            type={habit.type}
            cell={{ ...cell, toggled: cell.toggled }}
            isToday={isToday}
            dayLabel={dayName}
            variant="row"
          />
        ) : (
          <span
            key={cell.date}
            role="img"
            aria-label={`${dayName}: ${dayStateLabel(habit.type, cell.state, isToday)}`}
            className={cn(ROW_CELL_CLASS, dayCellClass(cell.state, isToday))}
          />
        );
      })}
    </li>
  );
}
