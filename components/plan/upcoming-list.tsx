"use client";

import { useState } from "react";

import { formatUpcomingWhen } from "@/lib/plan/format";
import type { Occurrence } from "@/lib/rules/plan/types";
import type { Upcoming } from "@/lib/rules/plan/upcoming";

import { OccurrenceRow } from "./occurrence-row";

/** UPCOMING (25a): up to 5 items in the next 7 days; "Show more" opens 14 days in place. */
export function UpcomingList({ upcoming }: { upcoming: Upcoming }) {
  const [expanded, setExpanded] = useState(false);
  const shown: Occurrence[] = expanded ? upcoming.more : upcoming.first;
  const hasMore = upcoming.more.length > upcoming.first.length;

  return (
    <section aria-labelledby="plan-upcoming" className="flex flex-col gap-2">
      <h2
        id="plan-upcoming"
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
      >
        UPCOMING
      </h2>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing in the next {expanded ? "two weeks" : "7 days"}.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((occurrence) => (
            <OccurrenceRow
              key={`${occurrence.item.id}|${occurrence.day}`}
              occurrence={occurrence}
              when={formatUpcomingWhen(occurrence.item, occurrence.day)}
            />
          ))}
        </ul>
      )}
      {hasMore && !expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="h-11 self-start text-sm font-semibold text-primary-text"
        >
          Show more
        </button>
      ) : null}
    </section>
  );
}
