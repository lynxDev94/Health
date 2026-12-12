import { addDays } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";

import type { Occurrence } from "./types";

/** Home's UPCOMING: the next 7 days, at most 5 items; "Show more" opens 14 days. */
export const UPCOMING_DAYS = 7;
export const UPCOMING_LIMIT = 5;
export const UPCOMING_MORE_DAYS = 14;
/** A cap for the expanded list, so a few daily repeats can't make it endless. */
export const UPCOMING_MORE_LIMIT = 50;

export type Upcoming = {
  /** shown at first */
  first: Occurrence[];
  /** shown after "Show more" (includes `first`) */
  more: Occurrence[];
};

/**
 * Items after today: the first up to 5 within 7 days, and the longer list (14 days) that
 * "Show more" expands to in place. `occurrences` must be sorted.
 */
export function upcoming(
  occurrences: readonly Occurrence[],
  today: IsoDate,
): Upcoming {
  const weekEnd = addDays(today, UPCOMING_DAYS);
  const moreEnd = addDays(today, UPCOMING_MORE_DAYS);
  const after = occurrences.filter((o) => o.day > today);
  return {
    first: after.filter((o) => o.day <= weekEnd).slice(0, UPCOMING_LIMIT),
    more: after.filter((o) => o.day <= moreEnd).slice(0, UPCOMING_MORE_LIMIT),
  };
}
