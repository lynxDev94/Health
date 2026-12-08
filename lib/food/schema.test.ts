import { describe, expect, it } from "vitest";

import { itemsForSql, logMealSchema } from "./schema";

const item = {
  name: "Rice",
  grams: 200,
  per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 },
  barcode: null,
};

const meal = {
  date: "2026-12-08",
  mealType: "lunch",
  source: "manual",
  items: [item],
  saveAs: null,
};

describe("logMealSchema", () => {
  it("accepts a valid meal", () => {
    expect(logMealSchema.safeParse(meal).success).toBe(true);
  });

  it("refuses empty meals, unknown sources and impossible values", () => {
    expect(logMealSchema.safeParse({ ...meal, items: [] }).success).toBe(false);
    expect(logMealSchema.safeParse({ ...meal, source: "fax" }).success).toBe(
      false,
    );
    expect(
      logMealSchema.safeParse({
        ...meal,
        items: [{ ...item, per100: { ...item.per100, kcal: 1000 } }],
      }).success,
    ).toBe(false);
    expect(
      logMealSchema.safeParse({ ...meal, items: [{ ...item, grams: 0 }] })
        .success,
    ).toBe(false);
    expect(
      logMealSchema.safeParse({
        ...meal,
        items: [{ ...item, barcode: "12ab" }],
      }).success,
    ).toBe(false);
  });

  it("links only scanned or estimated meals to a scan", () => {
    const scanId = "00000000-0000-4000-8000-00000000f001";
    expect(
      logMealSchema.safeParse({ ...meal, source: "photo", foodScanId: scanId })
        .success,
    ).toBe(true);
    // A manual item filled in with "Estimate".
    expect(
      logMealSchema.safeParse({ ...meal, source: "manual", foodScanId: scanId })
        .success,
    ).toBe(true);
    for (const source of ["barcode", "saved"] as const) {
      expect(
        logMealSchema.safeParse({ ...meal, source, foodScanId: scanId })
          .success,
      ).toBe(false);
    }
    expect(
      logMealSchema.safeParse({ ...meal, source: "text", foodScanId: "x" })
        .success,
    ).toBe(false);
  });

  it("trims names and refuses blank ones", () => {
    const parsed = logMealSchema.parse({
      ...meal,
      items: [{ ...item, name: "  Rice  " }],
      saveAs: " Usual lunch ",
    });
    expect(parsed.items[0]?.name).toBe("Rice");
    expect(parsed.saveAs).toBe("Usual lunch");
    expect(
      logMealSchema.safeParse({ ...meal, items: [{ ...item, name: "  " }] })
        .success,
    ).toBe(false);
  });
});

describe("itemsForSql", () => {
  it("maps to per-100 g columns, rounded to 0.1", () => {
    expect(
      itemsForSql([{ ...item, per100: { ...item.per100, kcal: 130.04 } }]),
    ).toEqual([
      {
        name: "Rice",
        grams: 200,
        kcal_per_100g: 130,
        protein_per_100g: 2.7,
        carbs_per_100g: 28,
        fat_per_100g: 0.3,
        barcode: null,
      },
    ]);
  });
});
