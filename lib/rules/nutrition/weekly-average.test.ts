import { describe, expect, it } from "vitest";

import { averageIntake, type DayIntake } from "./weekly-average";

const day = (overrides: Partial<DayIntake>): DayIntake => ({
  date: "2026-12-07",
  kcal: 2000,
  protein: 150,
  mealCount: 3,
  notFullyLogged: false,
  ...overrides,
});

describe("averageIntake", () => {
  it("averages logged days", () => {
    expect(
      averageIntake([day({ kcal: 2000 }), day({ kcal: 2300, protein: 165 })]),
    ).toEqual({ kcal: 2150, protein: 158, daysCounted: 2 });
  });

  it("leaves out days marked not fully logged and days without meals", () => {
    expect(
      averageIntake([
        day({ kcal: 2200 }),
        day({ kcal: 900, notFullyLogged: true }),
        day({ kcal: 0, protein: 0, mealCount: 0 }),
      ]),
    ).toEqual({ kcal: 2200, protein: 150, daysCounted: 1 });
  });

  it("is empty when no day counts", () => {
    expect(averageIntake([day({ notFullyLogged: true })])).toEqual({
      kcal: null,
      protein: null,
      daysCounted: 0,
    });
  });
});
