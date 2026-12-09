import Link from "next/link";

import {
  type MonthCell,
  TYPE_DOT,
  TYPE_OUTLINE,
} from "@/lib/planning/view-model";
import { startOfIsoWeek } from "@/lib/dates/iso-date-math";
import { cn } from "@/lib/utils";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";

const HEADINGS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function cellLabel(cell: MonthCell): string {
  const date = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${cell.date}T00:00:00Z`));
  const parts = [date];
  if (cell.done.length) parts.push(`${cell.done.length} done`);
  if (cell.planned) parts.push("planned");
  return parts.join(", ");
}

/** Month grid: filled dots for done sessions, an outline dot for the plan. */
export function MonthGrid({ cells }: { cells: MonthCell[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        aria-hidden="true"
        className="grid grid-cols-7 text-center text-[11px] font-bold text-muted-foreground"
      >
        {HEADINGS.map((h) => (
          <span key={h}>
            {h.slice(0, 1)}
            <span className="hidden md:inline">{h.slice(1)}</span>
          </span>
        ))}
      </div>
      <ol aria-label="Days" className="grid grid-cols-7 gap-1 lg:gap-1.5">
        {cells.map((cell) => (
          <li key={cell.date}>
            <Link
              href={`/calendar?week=${startOfIsoWeek(cell.date)}`}
              aria-label={cellLabel(cell)}
              aria-current={cell.isToday ? "date" : undefined}
              className={cn(
                "flex h-13 flex-col items-center justify-center gap-1 rounded-cell focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground md:h-20 lg:h-28 lg:items-stretch lg:justify-start lg:p-2",
                "bg-surface",
                // Today: an accent ring and number, not a fill, so every dot colour shows.
                cell.isToday
                  ? "ring-2 ring-primary-text ring-inset"
                  : "lg:hover:ring-2 lg:hover:ring-track",
                !cell.inMonth && !cell.isToday && "opacity-40",
              )}
            >
              <span
                className={cn(
                  "text-sm",
                  cell.isToday
                    ? "font-extrabold text-primary-text"
                    : "font-semibold",
                )}
              >
                {cell.dayNumber}
              </span>
              <span aria-hidden="true" className="flex h-1.5 gap-0.5 lg:hidden">
                {cell.done.slice(0, 3).map((type, i) => (
                  <span
                    key={i}
                    className={cn("size-1.5 rounded-full", TYPE_DOT[type])}
                  />
                ))}
                {cell.planned ? (
                  <span
                    className={cn(
                      "size-1.5 rounded-full border",
                      TYPE_OUTLINE[cell.planned],
                    )}
                  />
                ) : null}
              </span>
              <CellLabels done={cell.done} planned={cell.planned} />
            </Link>
          </li>
        ))}
      </ol>
      <ul
        aria-label="Legend"
        className="flex flex-wrap gap-3 pt-1 text-xs text-muted-foreground"
      >
        <Legend dot="bg-type-gym" label="Gym" />
        <Legend dot="bg-type-kettlebell" label="Kettlebell" />
        <Legend dot="bg-type-boxing" label="Boxing" />
        <Legend dot="bg-type-conditioning" label="Conditioning" />
        <Legend dot="bg-type-mobility" label="Mobility" />
        <Legend dot="border border-foreground-soft" label="Planned" />
      </ul>
    </div>
  );
}

/** Wide screens: the sessions by name instead of dots (at most three lines). */
function CellLabels({
  done,
  planned,
}: {
  done: readonly SessionType[];
  planned: SessionType | null;
}) {
  const items = [
    ...done.map((type) => ({ type, planned: false })),
    ...(planned ? [{ type: planned, planned: true }] : []),
  ].slice(0, 3);
  return (
    <span aria-hidden="true" className="hidden flex-col gap-1 lg:flex">
      {items.map((item, i) => (
        <span
          key={i}
          className="flex min-w-0 items-center gap-1.5 text-[11px] leading-tight"
        >
          <span
            className={cn(
              "size-2 shrink-0 rounded-full",
              item.planned
                ? cn("border", TYPE_OUTLINE[item.type])
                : TYPE_DOT[item.type],
            )}
          />
          <span className="truncate">{SESSION_LABELS[item.type]}</span>
        </span>
      ))}
    </span>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className={cn("size-2 rounded-full", dot)} />
      {label}
    </li>
  );
}

export function StatTile({
  label,
  value,
  suffix,
}: {
  label: string;
  value: string;
  suffix: string;
}) {
  return (
    <div className="rounded-[18px] bg-surface p-4">
      <p className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
        {label}
      </p>
      <p className="font-display text-[28px] leading-tight font-extrabold">
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{suffix}</p>
    </div>
  );
}
