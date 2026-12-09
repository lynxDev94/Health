import type { IsoDate } from "@/lib/dates/iso-date";
import type { HabitView } from "@/lib/habits/view-model";
import { cn } from "@/lib/utils";

import { HabitDayButton } from "./habit-day-button";
import {
  dayCellClass,
  dayStateLabel,
  GRID_CELL_CLASS,
  GridCellContent,
  HabitDayLegend,
} from "./habit-day-style";
import { SectionLabel } from "./section-label";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"] as const;

const dayLabelFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "Tue 8 Dec" */
function dayLabel(date: IsoDate): string {
  return dayLabelFormat.format(new Date(`${date}T00:00:00Z`));
}

/** One habit's last 5 weeks; the last 7 days can be tapped to change them. */
export function HabitDayGrid({
  view,
  today,
}: {
  view: HabitView;
  today: IsoDate;
}) {
  const { habit } = view;
  const editable = view.days.some((day) => day.toggled);

  return (
    <section aria-labelledby="days-heading" className="flex flex-col gap-2.5">
      <SectionLabel id="days-heading">LAST 5 WEEKS</SectionLabel>
      <div
        aria-hidden="true"
        className="grid grid-cols-7 gap-1.5 text-center text-[11px] text-muted-foreground"
      >
        {WEEKDAYS.map((label, index) => (
          <span key={index}>{label}</span>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1.5">
        {view.days.map((cell) => {
          const isToday = cell.date === today;
          const label = dayLabel(cell.date);
          return (
            <li key={cell.date}>
              {cell.toggled ? (
                <HabitDayButton
                  habitId={habit.id}
                  name={habit.name}
                  type={habit.type}
                  cell={{ ...cell, toggled: cell.toggled }}
                  isToday={isToday}
                  dayLabel={label}
                  variant="grid"
                />
              ) : (
                <span
                  role="img"
                  aria-label={`${label}: ${dayStateLabel(habit.type, cell.state, isToday)}`}
                  className={cn(
                    GRID_CELL_CLASS,
                    dayCellClass(cell.state, isToday),
                  )}
                >
                  <GridCellContent date={cell.date} state={cell.state} />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <HabitDayLegend
        type={habit.type}
        perWeek={habit.frequency === "per_week"}
      />
      {editable ? (
        <p className="text-[13px] text-muted-foreground">
          {habit.type === "avoid"
            ? "Tap a day in the last week to mark or clear a slip."
            : "Tap a day in the last week to tick or untick it."}
        </p>
      ) : null}
    </section>
  );
}
