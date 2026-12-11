import { describe, expect, it } from "vitest";

import {
  appearanceSchema,
  dayStartHourSchema,
  spacePrefsSchema,
  timeZoneSchema,
} from "./settings-schema";

describe("spacePrefsSchema", () => {
  it("accepts spaces that are on and a start space among them, or last", () => {
    expect(
      spacePrefsSchema.safeParse({ enabled: ["health", "plan"], start: "plan" })
        .success,
    ).toBe(true);
    expect(
      spacePrefsSchema.safeParse({ enabled: ["life"], start: "last" }).success,
    ).toBe(true);
  });

  it.each([
    { enabled: [], start: "last" },
    { enabled: ["health"], start: "plan" },
    { enabled: ["health", "health"], start: "last" },
    { enabled: ["budget"], start: "last" },
    { enabled: ["health"], start: "anywhere" },
  ])("refuses %j", (value) => {
    expect(spacePrefsSchema.safeParse(value).success).toBe(false);
  });
});

describe("appearanceSchema", () => {
  it("accepts one accent or one colour mode", () => {
    expect(appearanceSchema.parse({ accent: "volt" })).toEqual({
      accent: "volt",
    });
    expect(appearanceSchema.parse({ colorMode: "system" })).toEqual({
      colorMode: "system",
    });
  });

  it("accepts pink and purple (Plan batch 1)", () => {
    expect(appearanceSchema.parse({ accent: "pink" })).toEqual({
      accent: "pink",
    });
    expect(appearanceSchema.parse({ accent: "purple" })).toEqual({
      accent: "purple",
    });
  });

  it.each([{ accent: "teal" }, { colorMode: "sepia" }, {}, null])(
    "refuses %j",
    (value) => {
      expect(appearanceSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("timeZoneSchema", () => {
  it("accepts a known zone", () => {
    expect(timeZoneSchema.parse("Europe/Vilnius")).toBe("Europe/Vilnius");
  });

  it("stores the zone as Intl names it", () => {
    expect(timeZoneSchema.parse("europe/vilnius")).toBe("Europe/Vilnius");
  });

  it.each(["", "Not/AZone", "+05:00", "-03:30", "x".repeat(65)])(
    "refuses %j",
    (zone) => {
      expect(timeZoneSchema.safeParse(zone).success).toBe(false);
    },
  );
});

describe("dayStartHourSchema", () => {
  it("accepts whole hours from 0 to 6", () => {
    expect(dayStartHourSchema.parse(0)).toBe(0);
    expect(dayStartHourSchema.parse(6)).toBe(6);
  });

  it("rejects later hours and fractions", () => {
    expect(dayStartHourSchema.safeParse(7).success).toBe(false);
    expect(dayStartHourSchema.safeParse(-1).success).toBe(false);
    expect(dayStartHourSchema.safeParse(4.5).success).toBe(false);
  });
});
