import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { formatDayName, formatMonthTitle } from "@/lib/plan/format";
import {
  addMonths,
  type IsoMonth,
  type MonthWeek,
} from "@/lib/rules/plan/month-grid";
import { cn } from "@/lib/utils";

const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * The month grid (25a): weeks start on Monday; a day with items is filled with its first
 * item's colour, with a dot per further item; past days dimmed, today ringed in the
 * accent. < > change month (`basePath?month=`); a day opens its Day view.
 */
export function MonthCalendar({
  month,
  weeks,
  basePath,
  size = "card",
}: {
  month: IsoMonth;
  weeks: MonthWeek[];
  /** the page the < > links stay on */
  basePath: string;
  /** "full": the Calendar screen's taller cells */
  size?: "card" | "full";
}) {
  const title = formatMonthTitle(month);
  return (
    <section
      aria-label={`Month, ${title.toLowerCase()}`}
      className="flex flex-col gap-2 rounded-card bg-surface p-3"
    >
      <div className="flex items-center justify-between">
        <MonthLink
          href={`${basePath}?month=${addMonths(month, -1)}`}
          label="Previous month"
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </MonthLink>
        <h2 className="font-display text-2xl font-extrabold">{title}</h2>
        <MonthLink
          href={`${basePath}?month=${addMonths(month, 1)}`}
          label="Next month"
        >
          <ChevronRight size={20} aria-hidden="true" />
        </MonthLink>
      </div>
      <div
        aria-hidden="true"
        className="grid grid-cols-7 text-center text-[11px] font-bold text-muted-foreground"
      >
        {WEEKDAY_LETTERS.map((letter, index) => (
          <span key={index}>{letter}</span>
        ))}
      </div>
      <ul className="grid grid-cols-7 gap-1">
        {weeks.flat().map((cell, index) =>
          cell === null ? (
            <li key={`gap-${index}`} aria-hidden="true" />
          ) : (
            <li key={cell.date}>
              <Link
                href={`/plan/day/${cell.date}`}
                // 42 cells: prefetching each would load 42 Day views.
                prefetch={false}
                aria-label={`${formatDayName(cell.date)}${cell.count > 0 ? `, ${cell.count} ${cell.count === 1 ? "item" : "items"}` : ""}${cell.today ? ", today" : ""}`}
                aria-current={cell.today ? "date" : undefined}
                // The fill is the first item's colour (data, one of eight).
                style={cell.color ? { backgroundColor: cell.color } : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-cell text-sm font-bold",
                  size === "full" ? "h-16" : "h-11",
                  // Dark text on the bright item colours, like text on the accent.
                  cell.color ? "text-primary-foreground" : "text-foreground",
                  cell.past &&
                    (cell.color ? "opacity-60" : "text-muted-foreground/70"),
                  cell.today && "ring-2 ring-primary ring-inset",
                )}
              >
                {cell.dayOfMonth}
                <span aria-hidden="true" className="flex h-1.5 gap-0.5">
                  {Array.from({ length: cell.dots }, (_, dot) => (
                    <span
                      key={dot}
                      className="size-1.25 rounded-full bg-primary-foreground/55"
                    />
                  ))}
                </span>
              </Link>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function MonthLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      scroll={false}
      className="flex size-11 items-center justify-center rounded-full"
    >
      {children}
    </Link>
  );
}
