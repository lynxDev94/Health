import { describe, expect, it } from "vitest";

import { todayInZone } from "./today-in-zone";

describe("todayInZone", () => {
  // 2026-12-07 22:30 UTC
  const instant = new Date(Date.UTC(2026, 11, 7, 22, 30));

  it("uses the user's zone, not UTC", () => {
    expect(todayInZone("Europe/Vilnius", instant)).toBe("2026-12-08");
    expect(todayInZone("America/New_York", instant)).toBe("2026-12-07");
  });

  it("falls back to UTC for an unknown zone", () => {
    expect(todayInZone("Not/AZone", instant)).toBe("2026-12-07");
  });
});
