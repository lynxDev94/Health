import Link from "next/link";

import { YesterdayHabitCell } from "@/components/today/yesterday-habit-cell";
import type { TodaySummary } from "@/lib/rules/habits/today-status";
import type { HabitView, WeekCell } from "@/lib/habits/view-model";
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
const CELL_LABEL: Record<WeekCell, string> = {
  done: "done",
  today: "today, not done yet",
  open: "not done",
  off: "not scheduled",
};

type HabitWeekGridProps = {
  habits: readonly HabitView[];
  summary: TodaySummary;
  /** weekday index (0 = Mon) of yesterday when it falls in this week */
  yesterdayIndex?: number | null;
};

export function HabitWeekGrid({
  habits,
  summary,
  yesterdayIndex = null,
}: HabitWeekGridProps) {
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
              <HabitRow
                key={view.habit.id}
                view={view}
                yesterdayIndex={yesterdayIndex}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function HabitRow({
  view,
  yesterdayIndex,
}: {
  view: HabitView;
  yesterdayIndex: number | null;
}) {
  return (
    <li className="grid grid-cols-[1fr_repeat(7,26px)] items-center gap-1.5">
      <div className="min-w-0">
        <div className="truncate text-[15px] font-semibold">
          {view.habit.name}
        </div>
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
      {view.weekCells.map((cell, index) =>
        index === yesterdayIndex &&
        view.habit.type === "do" &&
        (cell === "done" || cell === "open") ? (
          <YesterdayHabitCell
            key={index}
            habitId={view.habit.id}
            name={view.habit.name}
            done={cell === "done"}
            dayName={DAY_NAMES[index]!}
          />
        ) : (
          <span
            key={index}
            role="img"
            aria-label={`${DAY_NAMES[index]}: ${CELL_LABEL[cell]}`}
            className={cn(
              "size-[26px] rounded-cell",
              cell === "done" && "bg-primary",
              cell === "today" && "border-2 border-dashed border-border-strong",
              cell === "open" && "bg-muted",
              cell === "off" && "border border-border",
            )}
          />
        ),
      )}
    </li>
  );
}
