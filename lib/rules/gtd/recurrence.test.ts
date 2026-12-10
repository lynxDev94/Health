import { describe, expect, it } from "vitest";

import { dayOf } from "@/lib/rules/dates/day-boundary";

import { nextOccurrence, nextRepeatDates, repeatRuleOf } from "./recurrence";

// 2026-12-10 is a Thursday.
const THU = "2026-12-10";

describe("nextOccurrence", () => {
  it("daily: the day after today, or after a later date", () => {
    expect(nextOccurrence({ kind: "daily" }, null, THU)).toBe("2026-12-11");
    expect(nextOccurrence({ kind: "daily" }, "2026-12-15", THU)).toBe(
      "2026-12-16",
    );
  });

  it("daily: skips missed days when done late", () => {
    expect(nextOccurrence({ kind: "daily" }, "2026-12-01", THU)).toBe(
      "2026-12-11",
    );
  });

  it("weekly: the next chosen weekday, never today again", () => {
    const monThu = { kind: "weekly" as const, weekdays: [1, 4] };
    expect(nextOccurrence(monThu, THU, THU)).toBe("2026-12-14");
    expect(nextOccurrence(monThu, null, "2026-12-14")).toBe("2026-12-17");
    // Due next Monday, done early: the Thursday after it.
    expect(nextOccurrence(monThu, "2026-12-14", THU)).toBe("2026-12-17");
  });

  it("weekly: one weekday comes back a week later", () => {
    expect(nextOccurrence({ kind: "weekly", weekdays: [4] }, THU, THU)).toBe(
      "2026-12-17",
    );
  });

  it("weekly: Sunday (7) across the end of the year", () => {
    expect(
      nextOccurrence({ kind: "weekly", weekdays: [7] }, null, "2026-12-28"),
    ).toBe("2027-01-03");
  });

  it("monthly: later this month, or next month", () => {
    expect(nextOccurrence({ kind: "monthly", monthDay: 15 }, null, THU)).toBe(
      "2026-12-15",
    );
    expect(nextOccurrence({ kind: "monthly", monthDay: 10 }, null, THU)).toBe(
      "2027-01-10",
    );
  });

  it("monthly: day 31 falls on the last day of shorter months", () => {
    const end = { kind: "monthly" as const, monthDay: 31 };
    expect(nextOccurrence(end, "2027-01-31", "2027-01-31")).toBe("2027-02-28");
    expect(nextOccurrence(end, "2028-01-31", "2028-01-31")).toBe("2028-02-29");
    expect(nextOccurrence(end, "2027-02-28", "2027-02-28")).toBe("2027-03-31");
    expect(nextOccurrence(end, "2027-04-30", "2027-04-30")).toBe("2027-05-31");
  });

  it("monthly: day 30 in February, then back to 30", () => {
    const day30 = { kind: "monthly" as const, monthDay: 30 };
    expect(nextOccurrence(day30, "2027-01-30", "2027-01-30")).toBe(
      "2027-02-28",
    );
    expect(nextOccurrence(day30, "2027-02-28", "2027-02-28")).toBe(
      "2027-03-30",
    );
  });

  it("monthly: December rolls into January", () => {
    expect(
      nextOccurrence({ kind: "monthly", monthDay: 5 }, "2026-12-05", THU),
    ).toBe("2027-01-05");
  });

  it("after completion: N days from the day it was done, whatever the due date", () => {
    const every3 = { kind: "after_completion" as const, everyDays: 3 };
    expect(nextOccurrence(every3, "2026-12-01", THU)).toBe("2026-12-13");
    expect(nextOccurrence(every3, "2026-12-20", THU)).toBe("2026-12-13");
  });

  it("uses the user's day: done at 01:30 before a 04:00 day start counts as yesterday", () => {
    // 2026-12-11 01:30 in Vilnius (UTC+2) is still 10 December for a 04:00 day start.
    const today = dayOf(new Date("2026-12-10T23:30:00Z"), "Europe/Vilnius", 4);
    expect(today).toBe(THU);
    expect(nextOccurrence({ kind: "daily" }, null, today)).toBe("2026-12-11");
  });

  it("is a calendar day across a DST change", () => {
    // Europe moves clocks forward on 2027-03-28.
    const today = dayOf(new Date("2027-03-27T22:30:00Z"), "Europe/Vilnius", 0);
    expect(today).toBe("2027-03-28");
    expect(nextOccurrence({ kind: "daily" }, null, today)).toBe("2027-03-29");
    expect(
      nextOccurrence({ kind: "weekly", weekdays: [7] }, null, "2027-03-21"),
    ).toBe("2027-03-28");
  });
});

describe("nextRepeatDates", () => {
  it("moves the due date and keeps show-from's distance before it", () => {
    expect(
      nextRepeatDates(
        { dueDate: "2026-12-10", showFrom: "2026-12-08" },
        { kind: "weekly", weekdays: [4] },
        THU,
      ),
    ).toEqual({ dueDate: "2026-12-17", showFrom: "2026-12-15" });
  });

  it("moves show-from when there is no due date", () => {
    expect(
      nextRepeatDates(
        { dueDate: null, showFrom: "2026-12-10" },
        { kind: "daily" },
        THU,
      ),
    ).toEqual({ dueDate: null, showFrom: "2026-12-11" });
  });

  it("without dates, the copy shows up on the next date", () => {
    expect(
      nextRepeatDates(
        { dueDate: null, showFrom: null },
        { kind: "after_completion", everyDays: 2 },
        THU,
      ),
    ).toEqual({ dueDate: null, showFrom: "2026-12-12" });
  });
});

describe("repeatRuleOf", () => {
  const none = {
    repeatKind: null,
    repeatWeekdays: null,
    repeatMonthDay: null,
    repeatEveryDays: null,
  };

  it("reads each kind from its columns", () => {
    expect(repeatRuleOf(none)).toBeNull();
    expect(repeatRuleOf({ ...none, repeatKind: "daily" })).toEqual({
      kind: "daily",
    });
    expect(
      repeatRuleOf({ ...none, repeatKind: "weekly", repeatWeekdays: [1, 4] }),
    ).toEqual({ kind: "weekly", weekdays: [1, 4] });
    expect(
      repeatRuleOf({ ...none, repeatKind: "monthly", repeatMonthDay: 31 }),
    ).toEqual({ kind: "monthly", monthDay: 31 });
    expect(
      repeatRuleOf({
        ...none,
        repeatKind: "after_completion",
        repeatEveryDays: 3,
      }),
    ).toEqual({ kind: "after_completion", everyDays: 3 });
  });

  it("is null when a kind's column is missing", () => {
    expect(repeatRuleOf({ ...none, repeatKind: "weekly" })).toBeNull();
    expect(repeatRuleOf({ ...none, repeatKind: "monthly" })).toBeNull();
  });
});
