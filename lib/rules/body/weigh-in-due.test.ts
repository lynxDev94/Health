import { describe, expect, it } from "vitest";

import { isWeighInDue } from "./weigh-in-due";

describe("isWeighInDue", () => {
  it("is due on the weigh-in day with nothing logged this week", () => {
    // 2026-12-07 is a Monday
    expect(
      isWeighInDue({
        today: "2026-12-07",
        weekday: 1,
        lastWeighIn: "2026-11-30",
      }),
    ).toBe(true);
  });

  it("stays due later in the week until logged", () => {
    expect(
      isWeighInDue({
        today: "2026-12-10",
        weekday: 1,
        lastWeighIn: "2026-11-30",
      }),
    ).toBe(true);
    expect(
      isWeighInDue({
        today: "2026-12-10",
        weekday: 1,
        lastWeighIn: "2026-12-08",
      }),
    ).toBe(false);
  });

  it("is not due before the weigh-in weekday", () => {
    expect(
      isWeighInDue({ today: "2026-12-08", weekday: 5, lastWeighIn: null }),
    ).toBe(false);
  });

  it("is due with no weigh-ins at all", () => {
    expect(
      isWeighInDue({ today: "2026-12-07", weekday: 1, lastWeighIn: null }),
    ).toBe(true);
  });
});
