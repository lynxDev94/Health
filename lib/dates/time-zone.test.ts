import { describe, expect, it } from "vitest";

import {
  FALLBACK_TIME_ZONE,
  isValidTimeZone,
  safeTimeZone,
  timeZoneOptions,
} from "./time-zone";

describe("time zones", () => {
  it("accepts IANA zones, including old aliases", () => {
    expect(isValidTimeZone("Europe/Vilnius")).toBe(true);
    expect(isValidTimeZone("Europe/Kiev")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
  });

  it.each(["", "Not/AZone", "Europe/Atlantis", "XXX-100"])(
    "rejects %j",
    (zone) => {
      expect(isValidTimeZone(zone)).toBe(false);
    },
  );

  it("falls back to UTC for a missing or invalid zone", () => {
    expect(safeTimeZone(null)).toBe(FALLBACK_TIME_ZONE);
    expect(safeTimeZone(undefined)).toBe(FALLBACK_TIME_ZONE);
    expect(safeTimeZone("Not/AZone")).toBe(FALLBACK_TIME_ZONE);
    expect(safeTimeZone("Europe/Vilnius")).toBe("Europe/Vilnius");
  });

  it("offers UTC first, then the zones in order, each one valid", () => {
    const options = timeZoneOptions();
    expect(options[0]).toBe("UTC");
    expect(options).toContain("Europe/Vilnius");
    expect(options.slice(1)).toEqual([...options.slice(1)].sort());
    expect(new Set(options).size).toBe(options.length);
    expect(options.every(isValidTimeZone)).toBe(true);
  });
});
