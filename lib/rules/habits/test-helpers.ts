import type { Habit, HabitLog } from "@/lib/habits/types";

export function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: "h1",
    name: "Habit",
    type: "do",
    target: null,
    unit: null,
    step: null,
    frequency: "daily",
    perWeekTarget: null,
    days: null,
    challengeDays: null,
    startDate: "2026-11-01",
    ...overrides,
  };
}

export function doneLog(date: string, habitId = "h1"): HabitLog {
  return { habitId, date, value: null, slip: false };
}
