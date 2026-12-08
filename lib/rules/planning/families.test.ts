import { describe, expect, it } from "vitest";

import { categoryOf, familiesOf, familyOf } from "./families";

describe("familyOf", () => {
  it("groups movement patterns into the four families", () => {
    expect(familyOf("push_horizontal")).toBe("push");
    expect(familyOf("push_vertical")).toBe("push");
    expect(familyOf("pull_horizontal")).toBe("pull");
    expect(familyOf("pull_vertical")).toBe("pull");
    expect(familyOf("squat")).toBe("squat");
    expect(familyOf("lunge")).toBe("squat");
    expect(familyOf("hinge")).toBe("hinge");
  });

  it("has no family for core, carry, conditioning, mobility or unknown", () => {
    for (const pattern of ["core", "carry", "conditioning", "mobility", null]) {
      expect(familyOf(pattern)).toBeNull();
    }
  });
});

describe("familiesOf", () => {
  it("returns each family once, in push/pull/squat/hinge order", () => {
    expect(
      familiesOf(["hinge", "push_vertical", "push_horizontal", "core", null]),
    ).toEqual(["push", "hinge"]);
  });
});

describe("categoryOf", () => {
  it("counts gym and kettlebell as strength", () => {
    expect(categoryOf("gym")).toBe("strength");
    expect(categoryOf("kettlebell")).toBe("strength");
  });

  it("counts boxing, conditioning and YouTube as conditioning", () => {
    expect(categoryOf("boxing")).toBe("conditioning");
    expect(categoryOf("conditioning")).toBe("conditioning");
    expect(categoryOf("youtube")).toBe("conditioning");
  });

  it("counts mobility on its own", () => {
    expect(categoryOf("mobility")).toBe("mobility");
  });
});
