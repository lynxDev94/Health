import { ArrowLeftRight, Check } from "lucide-react";
import Link from "next/link";

import {
  type DayRow,
  type Previous,
  TYPE_OUTLINE,
} from "@/lib/planning/view-model";
import { cn } from "@/lib/utils";

import { StartPlannedButton } from "./start-planned-button";

export function WeekList({ rows }: { rows: DayRow[] }) {
  return (
    // Phones and iPad portrait: one row per day. lg up: seven day columns side by side.
    <ol
      aria-label="Days"
      className="flex flex-col lg:grid lg:grid-cols-7 lg:gap-2"
    >
      {rows.map((row) => (
        <li
          key={row.date}
          aria-current={row.isToday ? "date" : undefined}
          className="flex items-center gap-3 border-b border-border py-1.5 lg:min-h-52 lg:flex-col lg:items-stretch lg:gap-3 lg:rounded-[18px] lg:border-b-0 lg:bg-surface lg:p-3 lg:aria-[current=date]:ring-2 lg:aria-[current=date]:ring-primary-text"
        >
          <div
            className={cn(
              "w-10 shrink-0 text-center lg:flex lg:w-auto lg:items-baseline lg:gap-1.5 lg:text-left",
              row.isToday ? "text-primary-text" : "text-muted-foreground",
            )}
          >
            <p className="text-[11px] font-bold">{row.weekday}</p>
            <p
              className={cn(
                "font-display text-2xl leading-tight font-extrabold",
                !row.isToday && "text-foreground",
              )}
            >
              {row.dayNumber}
            </p>
          </div>
          <div className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-1.5 lg:justify-start lg:gap-2.5">
            {row.done.map((item) => (
              <p
                key={item.id}
                className="flex items-center gap-2 text-sm lg:flex-wrap lg:items-start"
              >
                <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-inverse text-inverse-foreground">
                  <Check size={14} strokeWidth={3} aria-label="done" />
                </span>
                <span className="flex-1 truncate lg:min-w-0 lg:basis-[calc(100%-1.75rem)] lg:overflow-visible lg:break-words lg:hyphens-auto lg:whitespace-normal">
                  {item.label}
                </span>
                <span className="text-xs text-muted-foreground lg:pl-7">
                  {item.detail}
                </span>
              </p>
            ))}
            {row.plan ? <PlanLine row={row} /> : null}
          </div>
          {row.canSwap ? (
            <Link
              href={`/calendar/swap/${row.date}`}
              aria-label={`Swap ${row.weekdayName}`}
              className="flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-track text-foreground-soft hover:bg-muted lg:w-full lg:text-sm lg:font-semibold"
            >
              <ArrowLeftRight size={18} strokeWidth={2} aria-hidden="true" />
              <span className="hidden lg:inline">Swap</span>
            </Link>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function PlanLine({ row }: { row: DayRow }) {
  const plan = row.plan!;
  if (plan.kind === "rest") {
    return (
      <div className="flex flex-col gap-0.5">
        <p className="text-sm text-muted-foreground">
          {plan.label}
          {plan.badge ? ` · ${plan.badge}` : null}
        </p>
        <PreviousLine previous={plan.previous} indent={false} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-0.5">
      <div
        className={cn(
          "flex items-center gap-2 text-sm lg:flex-wrap lg:items-start",
          plan.inactive ? "text-muted-foreground" : "font-semibold",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-5 shrink-0 rounded-md border-2",
            plan.inactive ? "border-track" : TYPE_OUTLINE[plan.type],
          )}
        />
        <span
          className={cn(
            "flex-1 truncate lg:min-w-0 lg:basis-[calc(100%-1.75rem)] lg:overflow-visible lg:break-words lg:hyphens-auto lg:whitespace-normal",
            plan.inactive && "line-through",
          )}
        >
          {plan.label}
        </span>
        {plan.badge ? (
          <span className="text-xs font-normal text-muted-foreground lg:pl-7">
            {plan.badge}
          </span>
        ) : null}
        {row.canStart ? (
          <StartPlannedButton className="min-h-11 min-w-11 px-1 text-[13px] font-bold text-primary-text" />
        ) : null}
      </div>
      <PreviousLine previous={plan.previous} indent />
      {plan.lighten ? (
        <p className="pl-7 text-xs text-muted-foreground">
          Lighter: {plan.lighten}
        </p>
      ) : null}
    </div>
  );
}

/** The session the day had before, struck through, with where it went. */
function PreviousLine({
  previous,
  indent,
}: {
  previous: Previous | null;
  indent: boolean;
}) {
  if (!previous) return null;
  return (
    <p className={cn("text-xs text-muted-foreground", indent && "pl-7")}>
      <span className="line-through">{previous.name}</span> · {previous.fate}
    </p>
  );
}
