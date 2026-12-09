import { Check, X } from "lucide-react";

import type { HabitType } from "@/lib/habits/types";
import type { HabitDayState } from "@/lib/rules/habits/day-mark";
import { cn } from "@/lib/utils";

/** Today's week row: 26 px squares. */
export const ROW_CELL_CLASS = "size-[26px] rounded-cell";
/** The detail page's grid: full-width, 44 px tall cells with the day of the month. */
export const GRID_CELL_CLASS =
  "relative flex h-11 w-full flex-col items-center justify-center rounded-lg text-[11px] font-semibold";

/** One look per day state, shared by Today's week row, the heatmap and the detail grid. */
export function dayCellClass(state: HabitDayState, isToday: boolean): string {
  switch (state) {
    case "done":
      return "bg-primary text-primary-foreground";
    case "slip":
      return "bg-destructive/15 text-destructive ring-1 ring-destructive ring-inset";
    case "missed":
      return "bg-track";
    case "open":
      return isToday
        ? "border-2 border-dashed border-border-strong"
        : "bg-muted";
    case "off":
      return "border border-border";
    case "future":
      return "bg-muted/50";
  }
}

export function dayStateLabel(
  type: HabitType,
  state: HabitDayState,
  isToday: boolean,
): string {
  switch (state) {
    case "done":
      return type === "avoid" ? "clean" : "done";
    case "slip":
      return "slipped";
    case "missed":
      return "missed";
    case "open":
      return isToday ? "not done yet" : "not done";
    case "off":
      return "not scheduled";
    case "future":
      return "upcoming";
  }
}

/** Check for done, cross for a slip: the states don't rely on colour alone. */
export function DayStateIcon({
  state,
  size = 16,
}: {
  state: HabitDayState;
  size?: number;
}) {
  if (state === "done")
    return <Check size={size} strokeWidth={3} aria-hidden="true" />;
  if (state === "slip")
    return <X size={size} strokeWidth={3} aria-hidden="true" />;
  return null;
}

/** Day of the month plus the state icon, inside a grid cell. */
export function GridCellContent({
  date,
  state,
}: {
  date: string;
  state: HabitDayState;
}) {
  return (
    <>
      <span aria-hidden="true" className={state === "done" ? "" : "opacity-70"}>
        {Number(date.slice(8, 10))}
      </span>
      <DayStateIcon state={state} size={12} />
    </>
  );
}

const LEGEND: { state: HabitDayState; label: string }[] = [
  { state: "done", label: "Done" },
  { state: "missed", label: "Missed" },
  { state: "slip", label: "Slip" },
  { state: "off", label: "Not scheduled" },
];

/**
 * Legend for a single habit's grid: avoid habits show "Clean" and "Slip"; per-week
 * habits have no missed days.
 */
export function HabitDayLegend({
  type,
  perWeek,
}: {
  type: HabitType;
  perWeek: boolean;
}) {
  const items =
    type === "avoid"
      ? LEGEND.filter((item) => item.state !== "missed").map((item) =>
          item.state === "done" ? { ...item, label: "Clean" } : item,
        )
      : LEGEND.filter(
          (item) =>
            item.state !== "slip" && !(perWeek && item.state === "missed"),
        );
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
      {items.map((item) => (
        <li key={item.state} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn(
              "inline-block size-3 rounded-[3px]",
              dayCellClass(item.state, false),
            )}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
