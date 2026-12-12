"use client";

import { Repeat } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { IsoDate } from "@/lib/dates/iso-date";
import { formatItemTime } from "@/lib/plan/format";
import {
  DAY_END_HOUR,
  dayStartHour,
  layoutDay,
  MIN_ITEM_MINUTES,
} from "@/lib/rules/plan/day-layout";
import type { Occurrence } from "@/lib/rules/plan/types";
import { cn } from "@/lib/utils";

import { openPlanSheet } from "./plan-sheet-store";

/** One hour row's height: an empty hour is a tap target, so at least 44 px. */
const HOUR_PX = 48;
const GUTTER_PX = 46;
/** The drawn minimum (MIN_ITEM_MINUTES), less the 2 px gap between items. */
const MIN_ITEM_PX = (MIN_ITEM_MINUTES / 60) * HOUR_PX - 2;

/**
 * The Day view's hours (25b): an all-day row, hours from 06:00 (earlier if an item is),
 * overlapping items side by side, a now-line on today that it scrolls to on open. An
 * empty hour opens Add at that date and hour.
 */
export function DayView({
  date,
  occurrences,
  timeZone,
}: {
  date: IsoDate;
  /** this day's items, sorted */
  occurrences: Occurrence[];
  timeZone: string;
}) {
  const startHour = dayStartHour(occurrences);
  const hours = Array.from(
    { length: DAY_END_HOUR - startHour },
    (_, index) => startHour + index,
  );
  const placed = layoutDay(occurrences);
  const allDay = occurrences.filter((o) => o.item.allDay);
  const now = useNowMinutes(date, timeZone);
  const nowLine = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);

  useEffect(() => {
    if (now === null || scrolled.current || !nowLine.current) return;
    scrolled.current = true;
    nowLine.current.scrollIntoView({ block: "center" });
  }, [now]);

  const top = (minutes: number) => ((minutes - startHour * 60) / 60) * HOUR_PX;

  return (
    <div className="flex flex-col gap-3">
      {allDay.length > 0 ? (
        <section
          aria-label="All day"
          className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2"
        >
          <span className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
            ALL DAY
          </span>
          <ul className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {allDay.map((occurrence) => (
              <li key={occurrence.item.id}>
                <button
                  type="button"
                  onClick={() =>
                    openPlanSheet({
                      mode: "edit",
                      item: occurrence.item,
                      day: date,
                      done: occurrence.done,
                    })
                  }
                  // The item's colour is data (one of eight), not a theme colour.
                  style={{ backgroundColor: occurrence.item.color }}
                  className={cn(
                    "flex min-h-11 items-center rounded-cell px-3 text-[13px] font-semibold text-primary-foreground",
                    occurrence.done && "line-through opacity-60",
                  )}
                >
                  {occurrence.item.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="relative" style={{ height: hours.length * HOUR_PX }}>
        <ul aria-label="Hours">
          {hours.map((hour) => (
            <li
              key={hour}
              className="absolute inset-x-0 flex"
              style={{ top: (hour - startHour) * HOUR_PX, height: HOUR_PX }}
            >
              <span
                aria-hidden="true"
                className="-mt-2 shrink-0 text-[11px] text-muted-foreground/80"
                style={{ width: GUTTER_PX }}
              >
                {String(hour).padStart(2, "0")}:00
              </span>
              <button
                type="button"
                aria-label={`Add at ${String(hour).padStart(2, "0")}:00`}
                onClick={() => openPlanSheet({ mode: "new", date, hour })}
                className="flex-1 border-t border-muted"
              />
            </li>
          ))}
        </ul>

        <ul aria-label="Items">
          {placed.map(({ occurrence, start, end, column, columns, short }) => {
            const { item } = occurrence;
            const height = Math.max(
              ((end - start) / 60) * HOUR_PX - 2,
              MIN_ITEM_PX,
            );
            return (
              <li
                key={item.id}
                className="absolute"
                style={{
                  top: top(start) + 1,
                  height,
                  left: `calc(${GUTTER_PX + 4}px + (100% - ${GUTTER_PX + 4}px) * ${column / columns})`,
                  width: `calc((100% - ${GUTTER_PX + 4}px) / ${columns} - 3px)`,
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    openPlanSheet({
                      mode: "edit",
                      item,
                      day: date,
                      done: occurrence.done,
                    })
                  }
                  style={{ backgroundColor: item.color }}
                  className={cn(
                    "flex size-full overflow-hidden rounded-lg px-2 text-left text-primary-foreground",
                    short
                      ? "items-center gap-1.5"
                      : "flex-col items-start py-1",
                    occurrence.done && "opacity-55",
                  )}
                >
                  <span
                    className={cn(
                      "flex min-w-0 items-center gap-1 text-[13px] font-bold",
                      occurrence.done && "line-through",
                    )}
                  >
                    <span className="truncate">{item.title}</span>
                    {item.repeatKind !== "none" ? (
                      <Repeat
                        size={12}
                        strokeWidth={2.4}
                        aria-label="Repeats"
                        className="shrink-0"
                      />
                    ) : null}
                  </span>
                  <span className="shrink-0 text-[11px] opacity-75">
                    {formatItemTime(item)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {now !== null && now >= startHour * 60 ? (
          <div
            ref={nowLine}
            aria-label={`Now ${String(Math.floor(now / 60)).padStart(2, "0")}:${String(now % 60).padStart(2, "0")}`}
            role="img"
            className="pointer-events-none absolute right-0 h-0.5 bg-primary"
            style={{ top: top(now), left: GUTTER_PX - 2 }}
          >
            <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-primary" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Minutes since midnight in the user's zone while `date` is the calendar day there, else
 * null. Read after mount (and each minute), so the server render never guesses the time.
 */
function useNowMinutes(date: IsoDate, timeZone: string): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const read = () => {
      const map = Object.fromEntries(
        parts.formatToParts(new Date()).map((part) => [part.type, part.value]),
      );
      const today = `${map.year}-${map.month}-${map.day}`;
      setNow(
        today === date ? Number(map.hour) * 60 + Number(map.minute) : null,
      );
    };
    read();
    const timer = setInterval(read, 60_000);
    return () => clearInterval(timer);
  }, [date, timeZone]);
  return now;
}
