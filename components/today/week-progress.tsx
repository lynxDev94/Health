import { Check } from "lucide-react";
import Link from "next/link";

import type { IsoDate } from "@/lib/dates/iso-date";
import { startOfIsoWeek } from "@/lib/dates/iso-date-math";
import { getTodayWeek } from "@/lib/planning/today";
import { TYPE_OUTLINE } from "@/lib/planning/type-styles";
import { type DayRow, weekRows } from "@/lib/planning/view-model";
import { cn } from "@/lib/utils";

/**
 * Wide screens only: the week as seven days (done, planned or rest). Reads the same
 * cached week as the header, so it adds no query.
 */
export async function WeekProgress({ today }: { today: IsoDate }) {
  const { planned, finished, progress } = await getTodayWeek(today);
  const rows = weekRows({
    weekStart: startOfIsoWeek(today),
    planned,
    finished,
    today,
  });

  return (
    <section
      aria-labelledby="week-progress-title"
      className="hidden flex-col gap-3 rounded-card bg-surface p-4 lg:flex"
    >
      <div className="flex items-baseline justify-between">
        <h2
          id="week-progress-title"
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          THIS WEEK
        </h2>
        <Link
          href="/calendar"
          className="flex min-h-11 items-center text-sm font-semibold text-primary-text"
        >
          {progress.done} of {progress.total} sessions
        </Link>
      </div>
      <ol className="grid grid-cols-7 gap-2">
        {rows.map((row) => (
          <DayCell key={row.date} row={row} />
        ))}
      </ol>
    </section>
  );
}

function DayCell({ row }: { row: DayRow }) {
  const done = row.done.length > 0;
  const plan =
    row.plan?.kind === "session" && !row.plan.inactive ? row.plan : null;
  const state = done
    ? `done: ${row.done.map((d) => d.label).join(", ")}`
    : plan
      ? `planned: ${plan.label}`
      : "rest";

  return (
    <li
      aria-current={row.isToday ? "date" : undefined}
      aria-label={`${row.weekdayName} ${row.dayNumber}, ${state}`}
      className="flex flex-col items-center gap-1.5"
    >
      <span
        aria-hidden="true"
        className={cn(
          "text-[11px] font-bold",
          row.isToday ? "text-primary-text" : "text-muted-foreground",
        )}
      >
        {row.weekday}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "flex size-10 items-center justify-center rounded-full text-sm font-semibold",
          done
            ? "bg-primary text-primary-foreground"
            : plan
              ? cn("border-2", TYPE_OUTLINE[plan.type])
              : "bg-muted text-muted-foreground",
        )}
      >
        {done ? <Check size={18} strokeWidth={2.6} /> : row.dayNumber}
      </span>
    </li>
  );
}
