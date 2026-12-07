import { describe, expect, it } from "vitest";

import { formatDayLabel, formatNumber, formatWeekLabel } from "./format";

describe("format", () => {
  it("formats the Today day label", () => {
    expect(formatDayLabel("2026-12-07")).toBe("MON 07 DEC");
  });

  it("formats the week label", () => {
    expect(formatWeekLabel("2026-12-07")).toBe("Week 50");
  });

  it("groups thousands", () => {
    expect(formatNumber(2300)).toBe("2,300");
  });
});
