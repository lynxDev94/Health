import { describe, expect, it } from "vitest";

import { areaColorSchema, areaNameSchema } from "./area-schemas";
import { AREA_COLORS, hasAreaNamed } from "./areas";

describe("areaNameSchema", () => {
  it("trims and keeps one line", () => {
    expect(areaNameSchema.parse("  Side \n business ")).toBe("Side business");
  });

  it("needs 1 to 30 characters", () => {
    expect(areaNameSchema.safeParse("   ").success).toBe(false);
    expect(areaNameSchema.safeParse("x".repeat(30)).success).toBe(true);
    expect(areaNameSchema.safeParse("x".repeat(31)).success).toBe(false);
  });
});

describe("areaColorSchema", () => {
  it("takes only the palette", () => {
    for (const color of AREA_COLORS)
      expect(areaColorSchema.safeParse(color).success).toBe(true);
    expect(areaColorSchema.safeParse("#000000").success).toBe(false);
    expect(areaColorSchema.safeParse("#ff7a2e").success).toBe(false);
  });
});

describe("hasAreaNamed", () => {
  const areas = [
    { id: "1", name: "Business" },
    { id: "2", name: "Home" },
  ];

  it("finds a duplicate whatever the case and spaces", () => {
    expect(hasAreaNamed(" business ", areas)).toBe(true);
    expect(hasAreaNamed("Health", areas)).toBe(false);
  });

  it("lets an area keep its own name when renamed", () => {
    expect(hasAreaNamed("BUSINESS", areas, "1")).toBe(false);
    expect(hasAreaNamed("Home", areas, "1")).toBe(true);
  });
});
