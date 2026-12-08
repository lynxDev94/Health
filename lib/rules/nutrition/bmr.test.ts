import { describe, expect, it } from "vitest";

import { ageFromBirthYear, mifflinStJeor } from "./bmr";

describe("ageFromBirthYear", () => {
  it("is the year of today minus the birth year", () => {
    expect(ageFromBirthYear(1995, "2026-12-08")).toBe(31);
    expect(ageFromBirthYear(1995, "2027-01-01")).toBe(32);
  });

  it("rejects a birth year after today", () => {
    expect(() => ageFromBirthYear(2030, "2026-12-08")).toThrow();
  });
});

describe("mifflinStJeor", () => {
  it("adds 5 for men", () => {
    // 10 × 110 + 6.25 × 183 − 5 × 31 + 5
    expect(
      mifflinStJeor({ sex: "male", weightKg: 110, heightCm: 183, age: 31 }),
    ).toBe(2093.75);
  });

  it("subtracts 161 for women", () => {
    // 10 × 65 + 6.25 × 168 − 5 × 29 − 161
    expect(
      mifflinStJeor({ sex: "female", weightKg: 65, heightCm: 168, age: 29 }),
    ).toBe(1394);
  });

  it("rejects values outside the ranges", () => {
    expect(() =>
      mifflinStJeor({ sex: "male", weightKg: 10, heightCm: 183, age: 31 }),
    ).toThrow();
    expect(() =>
      mifflinStJeor({ sex: "male", weightKg: 80, heightCm: 183, age: 9 }),
    ).toThrow();
  });
});
