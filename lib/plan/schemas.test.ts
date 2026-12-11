import { describe, expect, it } from "vitest";

import { type PlanItemInput, planItemInputSchema } from "./schemas";

const base: PlanItemInput = {
  title: "Yoga",
  note: "",
  color: "#B28CFF",
  date: "2026-12-15",
  allDay: false,
  startTime: "10:00",
  endTime: "11:00",
  repeatKind: "none",
  repeatWeekdays: null,
  repeatUntil: null,
};

const parse = (change: Partial<PlanItemInput>) =>
  planItemInputSchema.safeParse({ ...base, ...change });

describe("planItemInputSchema", () => {
  it("trims, turns an empty note into none", () => {
    const result = parse({ title: "  Yoga  " });
    expect(result.success && result.data).toMatchObject({
      title: "Yoga",
      note: null,
    });
  });

  it("all day drops the times", () => {
    const result = parse({ allDay: true });
    expect(result.success && result.data).toMatchObject({
      startTime: null,
      endTime: null,
    });
  });

  it("weekly keeps sorted unique weekdays; other repeats drop them", () => {
    const weekly = parse({ repeatKind: "weekly", repeatWeekdays: [6, 2, 6] });
    expect(weekly.success && weekly.data.repeatWeekdays).toEqual([2, 6]);
    const daily = parse({ repeatKind: "daily", repeatWeekdays: [1] });
    expect(daily.success && daily.data.repeatWeekdays).toBeNull();
  });

  it("a one-off item has no repeat end", () => {
    const result = parse({ repeatUntil: "2027-01-01" });
    expect(result.success && result.data.repeatUntil).toBeNull();
  });

  it.each<[string, Partial<PlanItemInput>]>([
    ["an empty title", { title: "   " }],
    ["an 81-character title", { title: "x".repeat(81) }],
    ["a colour outside the palette", { color: "#FF0000" as "#FF5FA2" }],
    ["an end before the start", { startTime: "11:00", endTime: "10:00" }],
    ["an end equal to the start", { startTime: "10:00", endTime: "10:00" }],
    ["no times without all day", { startTime: null }],
    ["a time like 24:00", { endTime: "24:00" }],
    ["weekly without weekdays", { repeatKind: "weekly", repeatWeekdays: [] }],
    ["weekday 8", { repeatKind: "weekly", repeatWeekdays: [8] }],
    [
      "a repeat ending before it starts",
      { repeatKind: "daily", repeatUntil: "2026-12-14" },
    ],
    ["a date in 2101", { date: "2101-01-01" }],
  ])("refuses %s", (_, change) => {
    expect(parse(change).success).toBe(false);
  });
});
