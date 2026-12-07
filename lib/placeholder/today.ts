// Placeholder data for the parts of Today not built yet (food, workouts, weigh-ins).
// Habits use real data since Phase 1.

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
  weighIn: { lastKg: number; goalKg: number };
};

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
  weighIn: { lastKg: 108.6, goalKg: 90 },
};
