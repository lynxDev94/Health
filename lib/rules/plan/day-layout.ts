import type { Occurrence, WallTime } from "./types";

/** The Day view's hours when nothing falls outside them: 06:00 to midnight. */
export const DAY_START_HOUR = 6;
export const DAY_END_HOUR = 24;
/** Items shorter than this show their time on the title's line. */
export const SHORT_ITEM_MINUTES = 45;
/**
 * Items are drawn at least this tall (in minutes of the grid), so a 10-minute item stays
 * readable; overlaps are worked out at this size too, so back-to-back short items sit
 * side by side instead of covering each other.
 */
export const MIN_ITEM_MINUTES = 30;

export type PlacedItem = {
  occurrence: Occurrence;
  /** minutes since midnight */
  start: number;
  end: number;
  /** 0-based column within its group of overlapping items */
  column: number;
  /** how many columns its overlap group needs */
  columns: number;
  short: boolean;
};

export function minutesOf(time: WallTime): number {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return h * 60 + m;
}

/** First hour row of the Day view: 06:00, or earlier when an item starts earlier. */
export function dayStartHour(occurrences: readonly Occurrence[]): number {
  let hour = DAY_START_HOUR;
  for (const { item } of occurrences) {
    if (item.startTime === null) continue;
    hour = Math.min(hour, Math.floor(minutesOf(item.startTime) / 60));
  }
  return hour;
}

/**
 * Timed items placed side by side where they overlap. Items that overlap (directly or
 * through each other) form a group; each takes the first column free at its start, and
 * every item in the group is as wide as the group's column count.
 */
export function layoutDay(occurrences: readonly Occurrence[]): PlacedItem[] {
  const timed = occurrences
    .filter((o) => !o.item.allDay && o.item.startTime && o.item.endTime)
    .map((occurrence) => {
      const start = minutesOf(occurrence.item.startTime ?? "00:00");
      const end = minutesOf(occurrence.item.endTime ?? "00:00");
      return { occurrence, start, end };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const placed: PlacedItem[] = [];
  let group: PlacedItem[] = [];
  let columnEnds: number[] = [];
  let groupEnd = -1;

  const closeGroup = () => {
    for (const item of group) item.columns = columnEnds.length;
    group = [];
    columnEnds = [];
  };

  for (const { occurrence, start, end } of timed) {
    const drawnEnd = Math.max(end, start + MIN_ITEM_MINUTES);
    if (start >= groupEnd) closeGroup();
    let column = columnEnds.findIndex((columnEnd) => columnEnd <= start);
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(drawnEnd);
    } else {
      columnEnds[column] = drawnEnd;
    }
    const item: PlacedItem = {
      occurrence,
      start,
      end,
      column,
      columns: 1,
      short: end - start < SHORT_ITEM_MINUTES,
    };
    group.push(item);
    placed.push(item);
    groupEnd = Math.max(groupEnd, drawnEnd);
  }
  closeGroup();
  return placed;
}
