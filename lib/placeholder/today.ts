// Placeholder data for the Today shell (Phase 0). Replaced by real queries in later phases.

export type HabitDayStatus = "done" | "open";

export type TodayHabit = {
  id: string;
  name: string;
  detail: string;
  /** Streak text is highlighted with the accent when the habit is on a streak. */
  onStreak: boolean;
  /** Monday-first, 7 entries. */
  week: readonly HabitDayStatus[];
};

export type TodayPlaceholder = {
  sessionsDone: number;
  sessionsTarget: number;
  kcalEaten: number;
  kcalTarget: number;
  proteinEaten: number;
  proteinTarget: number;
  session: {
    type: string;
    minutes: number;
    title: string;
    summary: string;
  };
  habits: readonly TodayHabit[];
  weighIn: { lastKg: number; goalKg: number };
};

const EMPTY_WEEK = [
  "open",
  "open",
  "open",
  "open",
  "open",
  "open",
  "open",
] as const;

export const todayPlaceholder: TodayPlaceholder = {
  sessionsDone: 3,
  sessionsTarget: 5,
  kcalEaten: 1640,
  kcalTarget: 2300,
  proteinEaten: 96,
  proteinTarget: 165,
  session: {
    type: "Gym",
    minutes: 55,
    title: "Push day",
    summary: "Bench 3×8 @ 72.5 kg · OHP · Dips · +3",
  },
  habits: [
    {
      id: "no-smoking",
      name: "No smoking",
      detail: "23-day streak",
      onStreak: true,
      week: ["done", ...EMPTY_WEEK.slice(1)],
    },
    {
      id: "shadowboxing",
      name: "Shadowboxing",
      detail: "2× per week",
      onStreak: false,
      week: EMPTY_WEEK,
    },
    {
      id: "mobility",
      name: "Mobility 10 min",
      detail: "6-day streak",
      onStreak: false,
      week: ["done", ...EMPTY_WEEK.slice(1)],
    },
  ],
  weighIn: { lastKg: 108.6, goalKg: 90 },
};
