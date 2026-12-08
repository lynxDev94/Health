import { describe, expect, it } from "vitest";

import { defaultMealType, hourInZone } from "./meal-type";

describe("defaultMealType", () => {
  it("follows the time of day", () => {
    expect(defaultMealType(7)).toBe("breakfast");
    expect(defaultMealType(12)).toBe("lunch");
    expect(defaultMealType(16)).toBe("snack");
    expect(defaultMealType(19)).toBe("dinner");
    expect(defaultMealType(23)).toBe("snack");
    expect(defaultMealType(2)).toBe("snack");
  });
});

describe("hourInZone", () => {
  it("reads the hour in the zone", () => {
    const noonUtc = new Date("2026-12-08T12:30:00Z");
    expect(hourInZone("UTC", noonUtc)).toBe(12);
    expect(hourInZone("Europe/Vilnius", noonUtc)).toBe(14);
  });

  it("falls back to UTC for an unknown zone", () => {
    expect(hourInZone("Not/AZone", new Date("2026-12-08T05:00:00Z"))).toBe(5);
  });
});
