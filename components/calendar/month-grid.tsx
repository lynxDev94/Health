import Link from "next/link";

import {
  type MonthCell,
  TYPE_DOT,
  TYPE_OUTLINE,
} from "@/lib/planning/view-model";
import { startOfIsoWeek } from "@/lib/dates/iso-date-math";
import { cn } from "@/lib/utils";

const HEADINGS = ["M", "T", "W", "T", "F", "S", "S"];

function cellLabel(cell: MonthCell): string {
  const date = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${cell.date}T00:00:00Z`));
  const parts = [date];
  if (cell.isToday) parts.push("today");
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
        {HEADINGS.map((h, i) => (
          <span key={i}>{h}</span>
        ))}
      </div>
      <ol aria-label="Days" className="grid grid-cols-7 gap-1">
        {cells.map((cell) => (
          <li key={cell.date}>
            <Link
              href={`/calendar?week=${startOfIsoWeek(cell.date)}`}
              aria-label={cellLabel(cell)}
              className={cn(
                "flex h-13 flex-col items-center justify-center gap-1 rounded-cell",
                cell.isToday
                  ? "bg-inverse text-inverse-foreground"
                  : "bg-surface",
                !cell.inMonth && "opacity-40",
              )}
            >
              <span className="text-sm font-semibold">{cell.dayNumber}</span>
              <span aria-hidden="true" className="flex h-1.5 gap-0.5">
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
    <div className="rounded-[18px] bg-surface p-3.5">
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
