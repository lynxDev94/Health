// Placeholder data for the parts of Today not built yet (food, weekly session target, weigh-ins).
// Habits use real data since Phase 1, workouts since Phase 2a.

export type TodayPlaceholder = {
  sessionsDone: number;
  sessionsTarget: number;
  kcalEaten: number;
  kcalTarget: number;
  proteinEaten: number;
  proteinTarget: number;
  weighIn: { lastKg: number; goalKg: number };
};

export const todayPlaceholder: TodayPlaceholder = {
  sessionsDone: 3,
  sessionsTarget: 5,
  kcalEaten: 1640,
  kcalTarget: 2300,
  proteinEaten: 96,
  proteinTarget: 165,
  weighIn: { lastKg: 108.6, goalKg: 90 },
};
