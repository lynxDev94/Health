import { describe, expect, it } from "vitest";

import {
  fromDayNumber,
  isoWeekNumber,
  toDayNumber,
  weekdayIndex,
} from "./iso-date";

describe("iso-date", () => {
  it("round-trips day numbers", () => {
    expect(fromDayNumber(toDayNumber("2026-12-07"))).toBe("2026-12-07");
  });

  it("returns Monday as 0 and Sunday as 6", () => {
    expect(weekdayIndex("2026-12-07")).toBe(0);
    expect(weekdayIndex("2026-12-13")).toBe(6);
    expect(weekdayIndex("1969-12-29")).toBe(0);
  });

  it.each([
    ["2026-12-07", 50],
    ["2026-01-01", 1],
    ["2027-01-03", 53],
    ["2027-01-04", 1],
    ["2021-01-03", 53],
    ["2024-12-30", 1],
  ])("ISO week of %s is %i", (date, week) => {
    expect(isoWeekNumber(date)).toBe(week);
  });
});
