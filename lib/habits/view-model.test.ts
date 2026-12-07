import { describe, expect, it } from "vitest";

import { makeHabit } from "@/lib/rules/habits/test-helpers";

import { buildHabitsView } from "./view-model";

const noSmoking = makeHabit({
  id: "avoid",
  name: "No smoking",
  type: "avoid",
  startDate: "2024-01-01",
});

describe("buildHabitsView: avoid streaks", () => {
  it("keeps counting past the 400-day log window", () => {
    const view = buildHabitsView(
      { habits: [noSmoking], logs: [], lastSlips: new Map() },
      "2026-12-07",
    );
    // 2024-01-01 … 2026-12-07 inclusive
    expect(view.avoidHero?.avoid?.days).toBe(1072);
  });

  it("uses the latest slip even when it is older than the window", () => {
    const view = buildHabitsView(
      {
        habits: [noSmoking],
        logs: [],
        lastSlips: new Map([["avoid", "2025-01-10"]]),
      },
      "2026-12-07",
    );
    // clean since 2025-01-11
    expect(view.avoidHero?.avoid?.days).toBe(696);
  });

  it("shows a slip control for every avoid habit, not only the hero", () => {
    const second = makeHabit({ id: "avoid2", name: "No sugar", type: "avoid" });
    const view = buildHabitsView(
      { habits: [noSmoking, second], logs: [], lastSlips: new Map() },
      "2026-12-07",
    );
    expect(view.avoidHero?.habit.id).toBe("avoid");
    expect(view.daily.map((v) => v.habit.id)).toEqual(["avoid2"]);
  });
});
