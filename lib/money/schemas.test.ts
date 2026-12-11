import { describe, expect, it } from "vitest";

import { categoryNameSchema } from "./schemas";

describe("category names", () => {
  it("trims and joins up spaces", () => {
    expect(categoryNameSchema.parse("  Eating   out ")).toBe("Eating out");
    expect(categoryNameSchema.parse("Eating\tout")).toBe("Eating out");
    expect(categoryNameSchema.parse("\nFood\r\n")).toBe("Food");
  });

  it.each(["Eating\nout", "Eating\r\nout", "Food\u2028bills", "A\u0000B"])(
    "refuses a line break or control character: %j",
    (name) => {
      const result = categoryNameSchema.safeParse(name);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(
        "Keep the name on one line.",
      );
    },
  );

  it("needs a name of at most 30 characters", () => {
    expect(categoryNameSchema.safeParse("   ").success).toBe(false);
    expect(categoryNameSchema.safeParse("x".repeat(31)).success).toBe(false);
  });
});
