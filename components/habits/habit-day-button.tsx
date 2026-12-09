"use client";

import { useOptimistic, useState, useTransition } from "react";

import { setHabitDay } from "@/app/(app)/habits/actions";
import { useUndoToast } from "@/components/ui/undo-toast";
import type { HabitType } from "@/lib/habits/types";
import type { HabitDayCell } from "@/lib/habits/view-model";
import { type HabitDayState, isMarkedDay } from "@/lib/rules/habits/day-mark";
import { cn } from "@/lib/utils";

import {
  dayCellClass,
  dayStateLabel,
  GridCellContent,
  GRID_CELL_CLASS,
  ROW_CELL_CLASS,
} from "./habit-day-style";

type HabitDayButtonProps = {
  habitId: string;
  name: string;
  type: HabitType;
  cell: HabitDayCell & { toggled: HabitDayState };
  isToday: boolean;
  /** e.g. "Tuesday" or "Tue 8 Dec" */
  dayLabel: string;
  /** row: Today's 26 px squares. grid: the detail page's 44 px cells with the date. */
  variant: "row" | "grid";
};

/**
 * A day of the last 7 that can be changed after the fact: tick or untick a "do" habit,
 * mark or clear a slip. Optimistic; clearing a tick or marking a slip offers Undo.
 */
export function HabitDayButton({
  habitId,
  name,
  type,
  cell,
  isToday,
  dayLabel,
  variant,
}: HabitDayButtonProps) {
  const [state, setOptimisticState] = useOptimistic(cell.state);
  const [error, setError] = useState(false);
  const [, startTransition] = useTransition();
  const { show, toast } = useUndoToast();
  const marked = isMarkedDay(type, state);

  function save(next: HabitDayState, previous: HabitDayState) {
    const markNext = isMarkedDay(type, next);
    setError(false);
    startTransition(async () => {
      setOptimisticState(next);
      const result = await setHabitDay(habitId, cell.date, markNext).catch(
        () => ({ ok: false as const }),
      );
      if (!result.ok) {
        setError(true);
        return;
      }
      // Undo where the tap took something away: a tick, or a clean day.
      const lost = type === "avoid" ? markNext : !markNext;
      if (lost) {
        show(
          type === "avoid"
            ? `Slip marked: ${name}, ${dayLabel}`
            : `Unticked: ${name}, ${dayLabel}`,
          () => save(previous, next),
        );
      }
    });
  }

  return (
    <>
      <button
        type="button"
        aria-pressed={marked}
        aria-label={[
          type === "avoid"
            ? `Slip: ${name}, ${dayLabel}`
            : `${name} done, ${dayLabel}`,
          error ? "Not saved, try again" : null,
        ]
          .filter(Boolean)
          .join(". ")}
        title={`${dayLabel}: ${dayStateLabel(type, state, isToday)}`}
        onClick={() =>
          save(state === cell.state ? cell.toggled : cell.state, state)
        }
        className={cn(
          dayCellClass(state, isToday),
          variant === "row"
            ? `relative ${ROW_CELL_CLASS} after:absolute after:-inset-x-[3px] after:-inset-y-[9px]`
            : GRID_CELL_CLASS,
          error && "ring-2 ring-destructive",
        )}
      >
        {variant === "grid" ? (
          <GridCellContent date={cell.date} state={state} />
        ) : null}
      </button>
      {toast}
    </>
  );
}
