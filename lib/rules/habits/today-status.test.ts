import { describe, expect, it } from "vitest";

import { heatLevel, heatmapDays } from "./heatmap";
import { indexLogs } from "./log-index";
import { isDoneOn, isScheduledOn } from "./schedule";
import { doneLog, makeHabit } from "./test-helpers";
import { isDueToday, todaySummary, weekDoneCount } from "./today-status";

const TODAY = "2026-12-09"; // Wednesday

describe("isDoneOn", () => {
  it("do: done when a log exists", () => {
    const habit = makeHabit();
    expect(isDoneOn(habit, undefined)).toBe(false);
    expect(isDoneOn(habit, { value: null, slip: false })).toBe(true);
  });

  it("amount: done when the value reaches the target", () => {
    const habit = makeHabit({ type: "amount", target: 8000, step: 1000 });
    expect(isDoneOn(habit, { value: 7999, slip: false })).toBe(false);
    expect(isDoneOn(habit, { value: 8000, slip: false })).toBe(true);
  });

  it("avoid: done unless a slip is logged", () => {
    const habit = makeHabit({ type: "avoid" });
    expect(isDoneOn(habit, undefined)).toBe(true);
    expect(isDoneOn(habit, { value: null, slip: true })).toBe(false);
  });
});

describe("isScheduledOn", () => {
  it("respects set days and the start date", () => {
    const habit = makeHabit({ frequency: "set_days", days: [1, 3] });
    expect(isScheduledOn(habit, "2026-12-09")).toBe(true); // Wed
    expect(isScheduledOn(habit, "2026-12-10")).toBe(false); // Thu
    expect(isScheduledOn(makeHabit({ startDate: "2026-12-10" }), TODAY)).toBe(
      false,
    );
  });
});

describe("per-week habits", () => {
  const habit = makeHabit({ frequency: "per_week", perWeekTarget: 2 });

  it("counts done days in the current ISO week only", () => {
    const logs = indexLogs([
      doneLog("2026-12-06"),
      doneLog("2026-12-07"),
      doneLog("2026-12-08"),
    ]);
    expect(weekDoneCount(habit, logs, TODAY)).toBe(2); // Sun 6th is last week
  });

  it("is due until the weekly target is met, and on the day it is met", () => {
    expect(isDueToday(habit, indexLogs([doneLog("2026-12-07")]), TODAY)).toBe(
      true,
    );
    expect(
      isDueToday(
        habit,
        indexLogs([doneLog("2026-12-07"), doneLog("2026-12-08")]),
        TODAY,
      ),
    ).toBe(false);
    expect(
      isDueToday(
        habit,
        indexLogs([doneLog("2026-12-07"), doneLog(TODAY)]),
        TODAY,
      ),
    ).toBe(true);
  });

  it("is due on Monday regardless of last week", () => {
    const logs = indexLogs([doneLog("2026-12-05"), doneLog("2026-12-06")]);
    expect(isDueToday(habit, logs, "2026-12-07")).toBe(true);
  });
});

describe("todaySummary", () => {
  it("counts due and done habits for today", () => {
    const habits = [
      makeHabit({ id: "a" }),
      makeHabit({ id: "b" }),
      makeHabit({ id: "c", type: "avoid" }),
      makeHabit({ id: "d", frequency: "set_days", days: [5] }), // Friday only
    ];
    const logs = indexLogs([doneLog(TODAY, "a")]);
    expect(todaySummary(habits, logs, TODAY)).toEqual({ done: 2, due: 3 });
  });

  it("is 0 of 0 for a new user", () => {
    expect(todaySummary([], indexLogs([]), TODAY)).toEqual({ done: 0, due: 0 });
  });
});

describe("heatmap", () => {
  it("maps the done share to levels", () => {
    expect(heatLevel(0, 3)).toBe(0);
    expect(heatLevel(1, 4)).toBe(1);
    expect(heatLevel(1, 2)).toBe(2);
    expect(heatLevel(3, 3)).toBe(3);
    expect(heatLevel(0, 0)).toBe(0);
  });

  it("returns 5 Monday-first weeks ending this week", () => {
    const days = heatmapDays([makeHabit()], indexLogs([doneLog(TODAY)]), TODAY);
    expect(days).toHaveLength(35);
    expect(days[0]?.date).toBe("2026-11-09");
    expect(days.find((d) => d.isToday)).toMatchObject({
      date: TODAY,
      level: 3,
    });
    expect(days.at(-1)).toMatchObject({
      date: "2026-12-13",
      isFuture: true,
      level: 0,
    });
  });
});
