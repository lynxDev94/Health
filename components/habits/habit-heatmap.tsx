"use client";

import { useId, useState } from "react";

import { Chip } from "@/components/ui/chip";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { HabitType } from "@/lib/habits/types";
import type { HabitDayState } from "@/lib/rules/habits/day-mark";
import type { HeatmapDay } from "@/lib/rules/habits/heatmap";
import { cn } from "@/lib/utils";

import { dayCellClass, dayStateLabel, HabitDayLegend } from "./habit-day-style";
import { SectionLabel } from "./section-label";

const LEVEL_CLASS = [
  "bg-muted",
  "bg-primary/30",
  "bg-primary/60",
  "bg-primary",
] as const;
const LEVEL_LABEL = [
  "none done",
  "a few done",
  "about half done",
  "most done",
] as const;

export type HeatmapHabit = {
  id: string;
  name: string;
  type: HabitType;
  perWeek: boolean;
  days: readonly { date: IsoDate; state: HabitDayState }[];
};

const ALL = "all";

/** Last 5 weeks: all habits as one heat level per day, or one habit's done / missed / slip. */
export function HabitHeatmap({
  days,
  habits,
  today,
}: {
  days: readonly HeatmapDay[];
  habits: readonly HeatmapHabit[];
  today: IsoDate;
}) {
  const [selected, setSelected] = useState(ALL);
  const group = `heatmap-habit${useId()}`;
  const habit = habits.find((h) => h.id === selected) ?? null;

  return (
    <section aria-labelledby="heatmap-heading" className="flex flex-col gap-2">
      <SectionLabel id="heatmap-heading">LAST 5 WEEKS</SectionLabel>
      {habits.length > 1 ? (
        <fieldset className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-1">
          <legend className="sr-only">Show</legend>
          {[{ id: ALL, name: "All" }, ...habits].map((option) => (
            <Chip
              key={option.id}
              type="radio"
              name={group}
              value={option.id}
              checked={selected === option.id}
              onChange={() => setSelected(option.id)}
              className="shrink-0"
            >
              <span className="max-w-40 truncate">{option.name}</span>
            </Chip>
          ))}
        </fieldset>
      ) : null}
      {habit ? (
        <HabitDays habit={habit} today={today} />
      ) : (
        <AllHabitsDays days={days} />
      )}
    </section>
  );
}

function AllHabitsDays({ days }: { days: readonly HeatmapDay[] }) {
  return (
    <>
      <ol className="grid grid-cols-7 gap-[5px]">
        {days.map((day) => (
          <li
            key={day.date}
            className={cn(
              "h-4 rounded-[4px]",
              day.isFuture
                ? "bg-muted"
                : day.isToday && day.level === 0
                  ? "border-2 border-dashed border-border-strong"
                  : LEVEL_CLASS[day.level],
            )}
          >
            <span className="sr-only">
              {day.isFuture
                ? `${day.date}: upcoming`
                : `${day.date}: ${LEVEL_LABEL[day.level]}`}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-[11px] text-muted-foreground">
        Brighter = more habits done that day
      </p>
    </>
  );
}

function HabitDays({ habit, today }: { habit: HeatmapHabit; today: IsoDate }) {
  return (
    <>
      <ol aria-label={habit.name} className="grid grid-cols-7 gap-[5px]">
        {habit.days.map((day) => {
          const isToday = day.date === today;
          return (
            <li
              key={day.date}
              className={cn(
                "h-4 rounded-[4px]",
                dayCellClass(day.state, isToday),
              )}
            >
              <span className="sr-only">
                {`${day.date}: ${dayStateLabel(habit.type, day.state, isToday)}`}
              </span>
            </li>
          );
        })}
      </ol>
      <HabitDayLegend type={habit.type} perWeek={habit.perWeek} />
    </>
  );
}
