import { describe, expect, it } from "vitest";

import {
  foodKey,
  isKcalOnTarget,
  summarizeIntake,
  topFoods,
  trendDayState,
  trendRangeDates,
} from "./trends";
import type { DayIntake } from "./weekly-average";

const TODAY = "2026-12-09"; // a Wednesday
const TARGETS = { kcal: 2000, proteinG: 150 };

function day(
  date: string,
  kcal: number,
  protein: number,
  extra: Partial<DayIntake> = {},
): DayIntake {
  return {
    date,
    kcal,
    protein,
    mealCount: kcal > 0 ? 3 : 0,
    notFullyLogged: false,
    ...extra,
  };
}

describe("trendRangeDates", () => {
  it("covers this Monday to Sunday for the week", () => {
    expect(trendRangeDates("week", TODAY)).toEqual({
      from: "2026-12-07",
      to: "2026-12-13",
    });
  });

  it("ends today for 30 and 90 days", () => {
    expect(trendRangeDates("30", TODAY)).toEqual({
      from: "2026-11-10",
      to: TODAY,
    });
    expect(trendRangeDates("90", TODAY)).toEqual({
      from: "2026-09-11",
      to: TODAY,
    });
  });
});

describe("isKcalOnTarget", () => {
  it("accepts up to 10 % either side", () => {
    expect(isKcalOnTarget({ kcal: 1800 }, TARGETS)).toBe(true);
    expect(isKcalOnTarget({ kcal: 2200 }, TARGETS)).toBe(true);
    expect(isKcalOnTarget({ kcal: 1799 }, TARGETS)).toBe(false);
    expect(isKcalOnTarget({ kcal: 2201 }, TARGETS)).toBe(false);
  });
});

describe("summarizeIntake", () => {
  const days = [
    day("2026-12-07", 2100, 160), // on target, protein hit
    day("2026-12-08", 2600, 120, { notFullyLogged: true }), // excluded
    day("2026-12-09", 1700, 150), // under, protein hit
    day("2026-12-10", 0, 0), // future
  ];

  it("averages complete days only and counts targets on them", () => {
    expect(summarizeIntake(days, TARGETS, TODAY)).toEqual({
      averageKcal: 1900,
      averageProtein: 155,
      completeDays: 2,
      daysSoFar: 3,
      proteinHitDays: 2,
      kcalOnTargetDays: 1,
    });
  });

  it("has no target counts without targets, and no averages without complete days", () => {
    const summary = summarizeIntake([day("2026-12-09", 0, 0)], null, TODAY);
    expect(summary).toMatchObject({
      averageKcal: null,
      averageProtein: null,
      completeDays: 0,
      proteinHitDays: null,
      kcalOnTargetDays: null,
    });
  });
});

describe("trendDayState", () => {
  it("tells complete, incomplete, empty and future days apart", () => {
    expect(trendDayState(day("2026-12-08", 2000, 100), TODAY)).toBe("complete");
    expect(
      trendDayState(
        day("2026-12-08", 2000, 100, { notFullyLogged: true }),
        TODAY,
      ),
    ).toBe("incomplete");
    expect(trendDayState(day("2026-12-08", 0, 0), TODAY)).toBe("empty");
    expect(trendDayState(day("2026-12-10", 0, 0), TODAY)).toBe("future");
  });
});

describe("topFoods", () => {
  const items = [
    { date: "2026-12-07", name: "Oats", kcal: 300, protein: 10 },
    { date: "2026-12-07", name: "Chicken breast", kcal: 250, protein: 46.4 },
    { date: "2026-12-08", name: " chicken  BREAST", kcal: 250, protein: 46.4 },
    { date: "2026-12-08", name: "Olive oil", kcal: 400, protein: 0 },
  ];

  it("sums the same food however it was typed and ranks by kcal", () => {
    expect(topFoods(items, "kcal", 2)).toEqual([
      { name: "Chicken breast", kcal: 500, protein: 93, times: 2 },
      { name: "Olive oil", kcal: 400, protein: 0, times: 1 },
    ]);
  });

  it("ranks by protein and leaves out foods with none", () => {
    expect(topFoods(items, "protein").map((f) => f.name)).toEqual([
      "Chicken breast",
      "Oats",
    ]);
  });

  it("normalises names for matching", () => {
    expect(foodKey("  Greek   Yoghurt ")).toBe(foodKey("greek yoghurt"));
  });
});
