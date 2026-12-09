import { describe, expect, it } from "vitest";

import { dayOf } from "./day-boundary";

const VILNIUS = "Europe/Vilnius";

/** A Vilnius wall-clock time in winter (UTC+2). */
const winter = (day: number, hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, day, hour - 2, minute));

describe("dayOf", () => {
  // 2026-12-09 is a Wednesday.
  it("counts 00:30 Wednesday as Tuesday", () => {
    expect(dayOf(winter(9, 0, 30), VILNIUS, 4)).toBe("2026-12-08");
  });

  it("counts 03:59 as the previous day and 04:00 as the new one", () => {
    expect(dayOf(winter(9, 3, 59), VILNIUS, 4)).toBe("2026-12-08");
    expect(dayOf(winter(9, 4), VILNIUS, 4)).toBe("2026-12-09");
  });

  it("keeps midnight as the boundary with a start hour of 0", () => {
    expect(dayOf(winter(9, 0, 30), VILNIUS, 0)).toBe("2026-12-09");
    expect(dayOf(winter(8, 23, 59), VILNIUS, 0)).toBe("2026-12-08");
  });

  it("uses the local date, not UTC", () => {
    // 22:30 UTC on the 8th is 00:30 on the 9th in Vilnius, 17:30 on the 8th in New York.
    const instant = new Date(Date.UTC(2026, 11, 8, 22, 30));
    expect(dayOf(instant, VILNIUS, 0)).toBe("2026-12-09");
    expect(dayOf(instant, "America/New_York", 4)).toBe("2026-12-08");
  });

  it("goes back across a month and year boundary", () => {
    expect(dayOf(new Date(Date.UTC(2026, 11, 31, 23, 30)), VILNIUS, 4)).toBe(
      "2026-12-31",
    );
    expect(dayOf(new Date(Date.UTC(2027, 0, 1, 0, 30)), VILNIUS, 4)).toBe(
      "2026-12-31",
    );
  });

  describe("daylight saving (Vilnius)", () => {
    // Spring: 2026-03-29 03:00 local jumps to 04:00 (00:59:59 UTC → 01:00 UTC).
    it("starts the day right after the spring jump", () => {
      expect(dayOf(new Date(Date.UTC(2026, 2, 29, 0, 59)), VILNIUS, 4)).toBe(
        "2026-03-28",
      );
      expect(dayOf(new Date(Date.UTC(2026, 2, 29, 1, 0)), VILNIUS, 4)).toBe(
        "2026-03-29",
      );
    });

    // Autumn: 2026-10-25 04:00 local falls back to 03:00, so 03:30 happens twice.
    it("keeps both 03:30s of the autumn change on the previous day", () => {
      expect(dayOf(new Date(Date.UTC(2026, 9, 25, 0, 30)), VILNIUS, 4)).toBe(
        "2026-10-24",
      );
      expect(dayOf(new Date(Date.UTC(2026, 9, 25, 1, 30)), VILNIUS, 4)).toBe(
        "2026-10-24",
      );
      expect(dayOf(new Date(Date.UTC(2026, 9, 25, 2, 0)), VILNIUS, 4)).toBe(
        "2026-10-25",
      );
    });
  });

  it("handles a start hour that a spring jump skips (New York, 02:00)", () => {
    // 2026-03-08 02:00 EST jumps to 03:00 EDT (07:00 UTC).
    const ny = "America/New_York";
    expect(dayOf(new Date(Date.UTC(2026, 2, 8, 6, 59)), ny, 2)).toBe(
      "2026-03-07",
    );
    expect(dayOf(new Date(Date.UTC(2026, 2, 8, 7, 0)), ny, 2)).toBe(
      "2026-03-08",
    );
  });

  it("uses the latest start hour, 06:00", () => {
    expect(dayOf(winter(9, 5, 59), VILNIUS, 6)).toBe("2026-12-08");
    expect(dayOf(winter(9, 6), VILNIUS, 6)).toBe("2026-12-09");
  });

  it("works in a half-hour zone (Kolkata, UTC+5:30)", () => {
    // 22:29 UTC is 03:59 local on the 10th; 22:30 UTC is 04:00.
    expect(
      dayOf(new Date(Date.UTC(2026, 11, 9, 22, 29)), "Asia/Kolkata", 4),
    ).toBe("2026-12-09");
    expect(
      dayOf(new Date(Date.UTC(2026, 11, 9, 22, 30)), "Asia/Kolkata", 4),
    ).toBe("2026-12-10");
  });

  it("falls back to UTC for an unknown zone", () => {
    expect(dayOf(new Date(Date.UTC(2026, 11, 9, 3, 0)), "Not/AZone", 4)).toBe(
      "2026-12-08",
    );
  });

  it("rejects a start hour outside 0–6", () => {
    expect(() => dayOf(winter(9, 5), VILNIUS, 7)).toThrow(RangeError);
    expect(() => dayOf(winter(9, 5), VILNIUS, 1.5)).toThrow(RangeError);
  });
});
