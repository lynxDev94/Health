import type { HeatmapDay } from "@/lib/rules/habits/heatmap";
import { cn } from "@/lib/utils";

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

export function HabitHeatmap({ days }: { days: readonly HeatmapDay[] }) {
  return (
    <section aria-labelledby="heatmap-heading" className="flex flex-col gap-2">
      <SectionLabel id="heatmap-heading">LAST 5 WEEKS</SectionLabel>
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
    </section>
  );
}
