import { describe, expect, it } from "vitest";

import {
  canEditHabitDay,
  habitDayState,
  habitDays,
  isMarkedDay,
  markedDayState,
} from "./day-states";
import { indexLogs } from "./log-index";
import { doneLog, makeHabit } from "./test-helpers";

const TODAY = "2026-12-09"; // a Wednesday

describe("habitDayState", () => {
  it("marks a do habit done, missed, or open today", () => {
    const habit = makeHabit();
    expect(
      habitDayState(habit, doneLog("2026-12-08"), "2026-12-08", TODAY),
    ).toBe("done");
    expect(habitDayState(habit, undefined, "2026-12-08", TODAY)).toBe("missed");
    expect(habitDayState(habit, undefined, TODAY, TODAY)).toBe("open");
    expect(habitDayState(habit, undefined, "2026-12-10", TODAY)).toBe("future");
  });

  it("is off on unscheduled days and before the start", () => {
    const setDays = makeHabit({ frequency: "set_days", days: [1, 3] });
    expect(habitDayState(setDays, undefined, "2026-12-08", TODAY)).toBe("off");
    const late = makeHabit({ startDate: "2026-12-05" });
    expect(habitDayState(late, undefined, "2026-12-04", TODAY)).toBe("off");
  });

  it("shows an avoid habit's slips and clean days", () => {
    const avoid = makeHabit({ type: "avoid" });
    const slip = { value: null, slip: true };
    expect(habitDayState(avoid, slip, "2026-12-07", TODAY)).toBe("slip");
    expect(habitDayState(avoid, undefined, "2026-12-07", TODAY)).toBe("done");
    expect(habitDayState(avoid, undefined, TODAY, TODAY)).toBe("open");
    expect(habitDayState(avoid, slip, TODAY, TODAY)).toBe("slip");
  });

  it("never calls a per-week habit's day missed", () => {
    const weekly = makeHabit({ frequency: "per_week", perWeekTarget: 3 });
    expect(habitDayState(weekly, undefined, "2026-12-07", TODAY)).toBe("open");
  });

  it("counts an amount habit done only at its target", () => {
    const water = makeHabit({ type: "amount", target: 2000, step: 250 });
    const log = (value: number) => ({ value, slip: false });
    expect(habitDayState(water, log(2000), "2026-12-08", TODAY)).toBe("done");
    expect(habitDayState(water, log(1500), "2026-12-08", TODAY)).toBe("missed");
  });
});

describe("habitDays", () => {
  it("covers five Monday-first weeks ending this week", () => {
    const habit = makeHabit();
    const days = habitDays(habit, indexLogs([doneLog("2026-12-08")]), TODAY);
    expect(days).toHaveLength(35);
    expect(days[0]?.date).toBe("2026-11-09");
    expect(days.at(-1)?.date).toBe("2026-12-13");
    expect(days.find((d) => d.date === "2026-12-08")?.state).toBe("done");
  });
});

describe("canEditHabitDay", () => {
  const habit = makeHabit();

  it("allows today and the six days before", () => {
    expect(canEditHabitDay(habit, TODAY, TODAY)).toBe(true);
    expect(canEditHabitDay(habit, "2026-12-03", TODAY)).toBe(true);
    expect(canEditHabitDay(habit, "2026-12-02", TODAY)).toBe(false);
    expect(canEditHabitDay(habit, "2026-12-10", TODAY)).toBe(false);
  });

  it("refuses days a set-days habit isn't scheduled on", () => {
    // Mon/Wed/Fri; 2026-12-08 is a Tuesday.
    const setDays = makeHabit({ frequency: "set_days", days: [1, 3, 5] });
    expect(canEditHabitDay(setDays, "2026-12-08", TODAY)).toBe(false);
    expect(canEditHabitDay(setDays, "2026-12-07", TODAY)).toBe(true);
  });

  it("refuses days before the start and amount habits", () => {
    expect(
      canEditHabitDay(
        makeHabit({ startDate: "2026-12-08" }),
        "2026-12-07",
        TODAY,
      ),
    ).toBe(false);
    expect(canEditHabitDay(makeHabit({ type: "amount" }), TODAY, TODAY)).toBe(
      false,
    );
  });
});

describe("isMarkedDay and markedDayState", () => {
  it("treats done as the mark of a do habit and a slip as the mark of an avoid habit", () => {
    expect(isMarkedDay("do", "done")).toBe(true);
    expect(isMarkedDay("do", "missed")).toBe(false);
    expect(isMarkedDay("avoid", "slip")).toBe(true);
    expect(isMarkedDay("avoid", "done")).toBe(false);
  });

  it("gives the state a day shows after a tap", () => {
    const daily = makeHabit();
    expect(markedDayState(daily, "2026-12-08", TODAY, true)).toBe("done");
    expect(markedDayState(daily, "2026-12-08", TODAY, false)).toBe("missed");
    expect(markedDayState(daily, TODAY, TODAY, false)).toBe("open");

    const avoid = makeHabit({ type: "avoid" });
    expect(markedDayState(avoid, "2026-12-08", TODAY, true)).toBe("slip");
    expect(markedDayState(avoid, "2026-12-08", TODAY, false)).toBe("done");
  });
});
