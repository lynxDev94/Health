import type { IsoDate } from "@/lib/dates/iso-date";

export const HABIT_TYPES = ["do", "avoid", "amount"] as const;
export type HabitType = (typeof HABIT_TYPES)[number];

export const HABIT_FREQUENCIES = ["daily", "per_week", "set_days"] as const;
export type HabitFrequency = (typeof HABIT_FREQUENCIES)[number];

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** A habit as the rules see it (camelCase, no database concerns). */
export type Habit = {
  id: string;
  name: string;
  type: HabitType;
  target: number | null;
  unit: string | null;
  step: number | null;
  frequency: HabitFrequency;
  perWeekTarget: number | null;
  days: IsoWeekday[] | null;
  challengeDays: number | null;
  startDate: IsoDate;
};

/** One day's log for one habit. */
export type HabitLog = {
  habitId: string;
  date: IsoDate;
  value: number | null;
  slip: boolean;
};
