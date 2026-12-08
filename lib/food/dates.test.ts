import { describe, expect, it } from "vitest";

import { isLoggableDate, resolveLogDate, resolveViewDate } from "./dates";

const today = "2026-12-08";

describe("isLoggableDate", () => {
  it("allows today and up to 30 days back", () => {
    expect(isLoggableDate(today, today)).toBe(true);
    expect(isLoggableDate("2026-11-08", today)).toBe(true);
    expect(isLoggableDate("2026-11-07", today)).toBe(false);
  });

  it("refuses future and malformed dates", () => {
    expect(isLoggableDate("2026-12-09", today)).toBe(false);
    expect(isLoggableDate("2026-13-01", today)).toBe(false);
  });
});

describe("resolveLogDate", () => {
  it("falls back to today", () => {
    expect(resolveLogDate("2026-12-07", today)).toBe("2026-12-07");
    expect(resolveLogDate(undefined, today)).toBe(today);
    expect(resolveLogDate(["2026-12-07"], today)).toBe(today);
    expect(resolveLogDate("2025-01-01", today)).toBe(today);
  });
});

describe("resolveViewDate", () => {
  it("allows any past date", () => {
    expect(resolveViewDate("2025-01-01", today)).toBe("2025-01-01");
    expect(resolveViewDate("2027-01-01", today)).toBe(today);
  });
});
