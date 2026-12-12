import { describe, expect, it } from "vitest";

import { dayStartHour, layoutDay } from "./day-layout";
import { addMonths, isIsoMonth, monthGrid, monthRange } from "./month-grid";
import { expandOccurrences, itemDays } from "./occurrences";
import type { PlanDayState, PlanItem } from "./types";
import { upcoming } from "./upcoming";

let nextId = 1;
function item(overrides: Partial<PlanItem> = {}): PlanItem {
  return {
    id: `item-${nextId++}`,
    title: "Item",
    note: null,
    color: "#B28CFF",
    date: "2026-12-01",
    allDay: false,
    startTime: "10:00",
    endTime: "11:00",
    repeatKind: "none",
    repeatWeekdays: null,
    repeatUntil: null,
    createdAt: "2026-12-01T08:00:00Z",
    ...overrides,
  };
}

const days = (
  items: PlanItem[],
  from: string,
  to: string,
  states: PlanDayState[] = [],
) => expandOccurrences(items, states, from, to).map((o) => o.day);

describe("expandOccurrences", () => {
  it("a one-off item shows on its day only", () => {
    const yoga = item({ date: "2026-12-15" });
    expect(days([yoga], "2026-12-01", "2026-12-31")).toEqual(["2026-12-15"]);
    expect(days([yoga], "2026-12-16", "2026-12-31")).toEqual([]);
  });

  it("daily from the first day, never before it", () => {
    const walk = item({ date: "2026-12-30", repeatKind: "daily" });
    expect(days([walk], "2026-12-28", "2027-01-02")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("weekly on several weekdays (Tue and Sat)", () => {
    const yoga = item({
      date: "2026-12-01",
      repeatKind: "weekly",
      repeatWeekdays: [2, 6],
    });
    expect(days([yoga], "2026-12-01", "2026-12-14")).toEqual([
      "2026-12-01",
      "2026-12-05",
      "2026-12-08",
      "2026-12-12",
    ]);
  });

  it("weekly: the first day only counts when it is one of the weekdays", () => {
    // 2026-12-02 is a Wednesday.
    const yoga = item({
      date: "2026-12-02",
      repeatKind: "weekly",
      repeatWeekdays: [1],
    });
    expect(days([yoga], "2026-12-01", "2026-12-14")).toEqual([
      "2026-12-07",
      "2026-12-14",
    ]);
  });

  it("monthly on the 31st falls on the month's last day", () => {
    const rent = item({ date: "2027-01-31", repeatKind: "monthly" });
    expect(days([rent], "2027-01-01", "2027-05-31")).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
      "2027-05-31",
    ]);
    expect(days([rent], "2028-02-01", "2028-02-29")).toEqual(["2028-02-29"]);
  });

  it("monthly on the 29th and 30th through February", () => {
    const on29 = item({ date: "2027-01-29", repeatKind: "monthly" });
    const on30 = item({ date: "2027-01-30", repeatKind: "monthly" });
    expect(days([on29], "2027-02-01", "2027-03-31")).toEqual([
      "2027-02-28",
      "2027-03-29",
    ]);
    expect(days([on30], "2028-02-01", "2028-03-31")).toEqual([
      "2028-02-29",
      "2028-03-30",
    ]);
  });

  it("monthly: a range starting after the month's day begins next month", () => {
    const rent = item({ date: "2026-10-05", repeatKind: "monthly" });
    expect(days([rent], "2026-12-10", "2027-01-31")).toEqual(["2027-01-05"]);
  });

  it("monthly across the year end", () => {
    const cut = item({ date: "2026-11-15", repeatKind: "monthly" });
    expect(days([cut], "2026-12-01", "2027-01-31")).toEqual([
      "2026-12-15",
      "2027-01-15",
    ]);
  });

  it("stops after repeat_until (inclusive)", () => {
    const course = item({
      date: "2026-12-01",
      repeatKind: "daily",
      repeatUntil: "2026-12-03",
    });
    expect(days([course], "2026-11-25", "2026-12-31")).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
    expect(days([course], "2026-12-04", "2026-12-31")).toEqual([]);
  });

  it("a skipped day is left out and a done day is marked", () => {
    const walk = item({ date: "2026-12-01", repeatKind: "daily" });
    const states: PlanDayState[] = [
      { itemId: walk.id, day: "2026-12-02", state: "skipped" },
      { itemId: walk.id, day: "2026-12-03", state: "done" },
    ];
    const result = expandOccurrences(
      [walk],
      states,
      "2026-12-01",
      "2026-12-03",
    );
    expect(result.map((o) => [o.day, o.done])).toEqual([
      ["2026-12-01", false],
      ["2026-12-03", true],
    ]);
  });

  it("an 'only this day' change: the day skipped plus a one-off copy", () => {
    const yoga = item({
      title: "Yoga",
      date: "2026-12-01",
      repeatKind: "weekly",
      repeatWeekdays: [2],
    });
    const moved = item({
      title: "Yoga (moved)",
      date: "2026-12-09",
      startTime: "18:00",
      endTime: "19:00",
    });
    const result = expandOccurrences(
      [yoga, moved],
      [{ itemId: yoga.id, day: "2026-12-08", state: "skipped" }],
      "2026-12-01",
      "2026-12-15",
    );
    expect(result.map((o) => [o.day, o.item.title])).toEqual([
      ["2026-12-01", "Yoga"],
      ["2026-12-09", "Yoga (moved)"],
      ["2026-12-15", "Yoga"],
    ]);
  });

  it("all-day items come first, then by time", () => {
    const late = item({ title: "Late", startTime: "19:00", endTime: "20:00" });
    const early = item({
      title: "Early",
      startTime: "08:00",
      endTime: "09:00",
    });
    const allDay = item({
      title: "Birthday",
      allDay: true,
      startTime: null,
      endTime: null,
    });
    const result = expandOccurrences(
      [late, early, allDay],
      [],
      "2026-12-01",
      "2026-12-01",
    );
    expect(result.map((o) => o.item.title)).toEqual([
      "Birthday",
      "Early",
      "Late",
    ]);
  });

  it("refuses an empty or a too long range", () => {
    expect(() =>
      expandOccurrences([], [], "2026-12-02", "2026-12-01"),
    ).toThrow();
    expect(() =>
      expandOccurrences([], [], "2026-01-01", "2028-01-01"),
    ).toThrow();
  });

  it("itemDays of a one-off item outside the range is empty", () => {
    expect(
      itemDays(item({ date: "2027-01-01" }), "2026-12-01", "2026-12-31"),
    ).toEqual([]);
  });
});

describe("monthGrid", () => {
  it("weeks start on Monday: December 2026 starts on a Tuesday", () => {
    const weeks = monthGrid("2026-12", [], "2026-12-12");
    expect(weeks).toHaveLength(5);
    expect(weeks[0]?.[0]).toBeNull();
    expect(weeks[0]?.[1]?.date).toBe("2026-12-01");
    expect(weeks[4]?.[3]?.date).toBe("2026-12-31");
    expect(weeks[4]?.[4]).toBeNull();
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it("a month starting on Monday has no leading gap; February 2027 is 4 rows", () => {
    const weeks = monthGrid("2027-02", [], "2027-02-01");
    expect(weeks).toHaveLength(4);
    expect(weeks[0]?.[0]?.date).toBe("2027-02-01");
  });

  it("a month starting on Sunday needs 6 rows (August 2027)", () => {
    expect(monthGrid("2027-08", [], "2027-08-01")).toHaveLength(6);
  });

  it("first item's colour, a dot per further item (at most 3), past and today", () => {
    const allDay = item({
      color: "#5BE08A",
      allDay: true,
      startTime: null,
      endTime: null,
      date: "2026-12-12",
    });
    const timed = [1, 2, 3, 4].map((n) =>
      item({
        color: "#7CC4FF",
        date: "2026-12-12",
        startTime: `0${n}:00`,
        endTime: `0${n}:30`,
      }),
    );
    const past = item({ date: "2026-12-05", color: "#FF5C5C" });
    const occurrences = expandOccurrences(
      [...timed, allDay, past],
      [],
      "2026-12-01",
      "2026-12-31",
    );
    const cells = monthGrid("2026-12", occurrences, "2026-12-12").flat();
    const today = cells.find((c) => c?.date === "2026-12-12");
    expect(today).toMatchObject({
      count: 5,
      color: "#5BE08A",
      dots: 3,
      today: true,
      past: false,
    });
    expect(cells.find((c) => c?.date === "2026-12-05")).toMatchObject({
      count: 1,
      color: "#FF5C5C",
      dots: 0,
      past: true,
    });
    expect(cells.find((c) => c?.date === "2026-12-13")).toMatchObject({
      count: 0,
      color: null,
      past: false,
    });
  });

  it("month helpers", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(monthRange("2027-02")).toEqual({
      from: "2027-02-01",
      to: "2027-02-28",
    });
    expect(isIsoMonth("2026-13")).toBe(false);
    expect(isIsoMonth("2026-12")).toBe(true);
  });
});

describe("layoutDay", () => {
  it("overlapping items sit side by side; the rest take the full width", () => {
    const a = item({ title: "A", startTime: "10:00", endTime: "11:00" });
    const b = item({ title: "B", startTime: "10:30", endTime: "12:00" });
    const c = item({ title: "C", startTime: "11:00", endTime: "11:30" });
    const d = item({ title: "D", startTime: "14:00", endTime: "14:30" });
    const placed = layoutDay(
      expandOccurrences([a, b, c, d], [], "2026-12-01", "2026-12-01"),
    );
    const byTitle = Object.fromEntries(
      placed.map((p) => [
        p.occurrence.item.title,
        [p.column, p.columns, p.short],
      ]),
    );
    expect(byTitle).toEqual({
      A: [0, 2, false],
      B: [1, 2, false],
      // C starts when A ends: it reuses A's column within the same group.
      C: [0, 2, true],
      D: [0, 1, true],
    });
  });

  it("back-to-back short items sit side by side (they are drawn 30 minutes tall)", () => {
    const a = item({ title: "A", startTime: "10:00", endTime: "10:15" });
    const b = item({ title: "B", startTime: "10:15", endTime: "10:30" });
    const c = item({ title: "C", startTime: "10:30", endTime: "11:00" });
    const placed = layoutDay(
      expandOccurrences([a, b, c], [], "2026-12-01", "2026-12-01"),
    );
    const byTitle = Object.fromEntries(
      placed.map((p) => [p.occurrence.item.title, [p.column, p.columns]]),
    );
    // A is drawn to 10:30, so B moves beside it; C starts when A's drawing ends.
    expect(byTitle).toEqual({ A: [0, 2], B: [1, 2], C: [0, 2] });
  });

  it("a chain of overlaps is one group (A–B and B–C, not A–C)", () => {
    const a = item({ title: "A", startTime: "09:00", endTime: "10:00" });
    const b = item({ title: "B", startTime: "09:30", endTime: "11:00" });
    const c = item({ title: "C", startTime: "10:30", endTime: "11:30" });
    const placed = layoutDay(
      expandOccurrences([a, b, c], [], "2026-12-01", "2026-12-01"),
    );
    expect(
      placed.map((p) => [p.occurrence.item.title, p.column, p.columns]),
    ).toEqual([
      ["A", 0, 2],
      ["B", 1, 2],
      ["C", 0, 2],
    ]);
  });

  it("all-day items are not placed in the hours", () => {
    const allDay = item({ allDay: true, startTime: null, endTime: null });
    expect(
      layoutDay(expandOccurrences([allDay], [], "2026-12-01", "2026-12-01")),
    ).toEqual([]);
  });

  it("the hours start at 06:00, or earlier for an earlier item", () => {
    expect(dayStartHour([])).toBe(6);
    const early = item({ startTime: "04:30", endTime: "05:00" });
    expect(
      dayStartHour(expandOccurrences([early], [], "2026-12-01", "2026-12-01")),
    ).toBe(4);
  });
});

describe("upcoming", () => {
  it("next 7 days, at most 5; Show more reaches 14 days", () => {
    const daily = item({ date: "2026-12-12", repeatKind: "daily" });
    const occurrences = expandOccurrences(
      [daily],
      [],
      "2026-12-12",
      "2026-12-31",
    );
    const result = upcoming(occurrences, "2026-12-12");
    expect(result.first.map((o) => o.day)).toEqual([
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
    ]);
    expect(result.more).toHaveLength(14);
    expect(result.more.at(-1)?.day).toBe("2026-12-26");
  });

  it("nothing from today or past the week in the first list", () => {
    const today = item({ date: "2026-12-12" });
    const later = item({ date: "2026-12-22" });
    const occurrences = expandOccurrences(
      [today, later],
      [],
      "2026-12-12",
      "2026-12-31",
    );
    const result = upcoming(occurrences, "2026-12-12");
    expect(result.first).toEqual([]);
    expect(result.more.map((o) => o.day)).toEqual(["2026-12-22"]);
  });
});
