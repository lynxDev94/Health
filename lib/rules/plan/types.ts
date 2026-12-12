import type { IsoDate } from "@/lib/dates/iso-date";

/** The 8 item colours (25c); the database accepts only these. */
export const PLAN_COLORS = [
  "#FF5FA2",
  "#FF5C5C",
  "#FF9F43",
  "#FFD23F",
  "#5BE08A",
  "#4FD1C5",
  "#7CC4FF",
  "#B28CFF",
] as const;
export type PlanColor = (typeof PLAN_COLORS)[number];

export const PLAN_COLOR_NAMES: Record<PlanColor, string> = {
  "#FF5FA2": "Pink",
  "#FF5C5C": "Red",
  "#FF9F43": "Orange",
  "#FFD23F": "Yellow",
  "#5BE08A": "Green",
  "#4FD1C5": "Teal",
  "#7CC4FF": "Blue",
  "#B28CFF": "Purple",
};

export const PLAN_REPEAT_KINDS = [
  "none",
  "daily",
  "weekly",
  "monthly",
] as const;
export type PlanRepeatKind = (typeof PLAN_REPEAT_KINDS)[number];

/** Local wall-clock time as "HH:MM" (24-hour). */
export type WallTime = string;

export type PlanItem = {
  id: string;
  title: string;
  note: string | null;
  color: PlanColor;
  /** the day of a one-off item; the first day of a repeating one */
  date: IsoDate;
  allDay: boolean;
  /** null when all day */
  startTime: WallTime | null;
  endTime: WallTime | null;
  repeatKind: PlanRepeatKind;
  /** weekly only: ISO weekdays, 1 = Monday … 7 = Sunday */
  repeatWeekdays: number[] | null;
  repeatUntil: IsoDate | null;
  createdAt: string;
};

export type PlanDayState = {
  itemId: string;
  day: IsoDate;
  state: "done" | "skipped";
};

/** One item on one day. */
export type Occurrence = {
  item: PlanItem;
  day: IsoDate;
  done: boolean;
};
