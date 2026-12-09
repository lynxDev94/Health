import { describe, expect, it } from "vitest";

import { defaultMealType, hourInZone } from "./meal-type";

describe("defaultMealType", () => {
  it("follows the time of day: before 11 Breakfast, 11–16 Lunch, 16–21 Dinner", () => {
    expect(defaultMealType(7, 4)).toBe("breakfast");
    expect(defaultMealType(10, 4)).toBe("breakfast");
    expect(defaultMealType(11, 4)).toBe("lunch");
    expect(defaultMealType(15, 4)).toBe("lunch");
    expect(defaultMealType(16, 4)).toBe("dinner");
    expect(defaultMealType(20, 4)).toBe("dinner");
    expect(defaultMealType(21, 4)).toBe("snack");
    expect(defaultMealType(23, 4)).toBe("snack");
  });

  it("counts hours before the day starts as yesterday's late snack", () => {
    expect(defaultMealType(2, 4)).toBe("snack");
    expect(defaultMealType(3, 4)).toBe("snack");
    expect(defaultMealType(4, 4)).toBe("breakfast");
    // A day starting at midnight: early hours are breakfast.
    expect(defaultMealType(2, 0)).toBe("breakfast");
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
