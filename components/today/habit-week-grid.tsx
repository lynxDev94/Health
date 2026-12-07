import Link from "next/link";

import type { TodayHabit } from "@/lib/placeholder/today";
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
  habits: readonly TodayHabit[];
  /** 0 = Monday … 6 = Sunday. */
  todayIndex: number;
};

export function HabitWeekGrid({ habits, todayIndex }: HabitWeekGridProps) {
  return (
    <section aria-labelledby="habits-heading" className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between">
        <h2
          id="habits-heading"
          className="font-display text-2xl font-bold tracking-[0.04em]"
        >
          HABITS THIS WEEK
        </h2>
        <Link
          href="/habits"
          className="-mr-2 inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary-text"
        >
          All
        </Link>
      </div>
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
        {habits.map((habit) => (
          <HabitRow key={habit.id} habit={habit} todayIndex={todayIndex} />
        ))}
      </ul>
    </section>
  );
}

function HabitRow({
  habit,
  todayIndex,
}: {
  habit: TodayHabit;
  todayIndex: number;
}) {
  return (
    <li className="grid grid-cols-[1fr_repeat(7,26px)] items-center gap-1.5">
      <div>
        <div className="text-[15px] font-semibold">{habit.name}</div>
        <div
          className={cn(
            "text-xs",
            habit.onStreak
              ? "font-semibold text-primary-text"
              : "text-muted-foreground",
          )}
        >
          {habit.detail}
        </div>
      </div>
      {habit.week.map((status, index) => (
        <DayCell
          key={index}
          done={status === "done"}
          isToday={index === todayIndex && status !== "done"}
          label={`${DAY_NAMES[index]}: ${status === "done" ? "done" : "not done"}`}
        />
      ))}
    </li>
  );
}

function DayCell({
  done,
  isToday,
  label,
}: {
  done: boolean;
  isToday: boolean;
  label: string;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "size-[26px] rounded-cell",
        done && "bg-primary",
        !done && isToday && "border-2 border-dashed border-border-strong",
        !done && !isToday && "bg-muted",
      )}
    />
  );
}
