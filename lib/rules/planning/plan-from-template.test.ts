import { describe, expect, it } from "vitest";

import { type TemplateDay, plannedRowsForWeek } from "./plan-from-template";

const template: TemplateDay[] = [
  {
    weekday: 1,
    type: "gym",
    title: "Push",
    routineId: "r1",
    videoId: null,
    minutes: 55,
    note: null,
  },
  {
    weekday: 3,
    type: "boxing",
    title: null,
    routineId: null,
    videoId: null,
    minutes: 35,
    note: null,
  },
  {
    weekday: 5,
    type: "follow_along",
    title: "Hip Mobility",
    routineId: null,
    videoId: "GffXQl3zvUI",
    minutes: 15,
    note: null,
  },
  {
    weekday: 7,
    type: null,
    title: "ignored",
    routineId: "r1",
    videoId: "GffXQl3zvUI",
    minutes: 10,
    note: "walk",
  },
];

describe("plannedRowsForWeek", () => {
  it("fills a future week, with rest days where the template has none", () => {
    const rows = plannedRowsForWeek({
      template,
      weekStart: "2026-12-14",
      existingDates: new Set(),
      today: "2026-12-09",
    });
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual({
      date: "2026-12-14",
      type: "gym",
      title: "Push",
      routineId: "r1",
      videoId: null,
      minutes: 55,
      note: null,
    });
    expect(rows[4]).toMatchObject({
      type: "follow_along",
      videoId: "GffXQl3zvUI",
    });
    expect(rows[1]).toMatchObject({ date: "2026-12-15", type: null });
    expect(rows[6]).toEqual({
      date: "2026-12-20",
      type: null,
      title: null,
      routineId: null,
      videoId: null,
      minutes: null,
      note: "walk",
    });
  });

  it("never back-fills days before today and keeps existing rows", () => {
    const rows = plannedRowsForWeek({
      template,
      weekStart: "2026-12-07",
      existingDates: new Set(["2026-12-10"]),
      today: "2026-12-09",
    });
    expect(rows.map((r) => r.date)).toEqual([
      "2026-12-09",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });

  it("crosses the year boundary", () => {
    const rows = plannedRowsForWeek({
      template,
      weekStart: "2026-12-28",
      existingDates: new Set(),
      today: "2026-12-28",
    });
    expect(rows.at(-1)?.date).toBe("2027-01-03");
  });
});
