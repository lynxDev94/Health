import { describe, expect, it } from "vitest";

import {
  formatHoursMinutes,
  fromLocalInputValue,
  toLocalInputValue,
} from "./format";

describe("formatHoursMinutes", () => {
  it("shows hours and minutes", () => {
    expect(formatHoursMinutes((14 * 60 + 12) * 60_000)).toBe("14 h 12 min");
    expect(formatHoursMinutes(5 * 3_600_000)).toBe("5 h");
    expect(formatHoursMinutes(45 * 60_000 + 59_000)).toBe("45 min");
    expect(formatHoursMinutes(-1)).toBe("0 min");
  });
});

describe("datetime-local values", () => {
  it("round-trips a minute in the local time zone", () => {
    const ms = new Date(2026, 11, 8, 19, 42).getTime();
    expect(toLocalInputValue(ms)).toBe("2026-12-08T19:42");
    expect(fromLocalInputValue("2026-12-08T19:42")).toBe(ms);
  });

  it("drops seconds", () => {
    const ms = new Date(2026, 11, 8, 19, 42, 37).getTime();
    expect(toLocalInputValue(ms)).toBe("2026-12-08T19:42");
  });

  it("reads blank or malformed input as NaN", () => {
    expect(fromLocalInputValue("")).toBeNaN();
    expect(fromLocalInputValue("19:42")).toBeNaN();
  });
});
