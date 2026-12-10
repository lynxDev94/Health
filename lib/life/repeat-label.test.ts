import { describe, expect, it } from "vitest";

import { repeatLabel } from "./repeat-label";

describe("repeatLabel", () => {
  it("names each kind", () => {
    expect(repeatLabel({ kind: "daily" })).toBe("Daily");
    expect(repeatLabel({ kind: "weekly", weekdays: [1, 4] })).toBe(
      "Weekly · Mon, Thu",
    );
    expect(
      repeatLabel({ kind: "weekly", weekdays: [1, 2, 3, 4, 5, 6, 7] }),
    ).toBe("Every day");
    expect(repeatLabel({ kind: "monthly", monthDay: 31 })).toBe(
      "Monthly · day 31",
    );
    expect(repeatLabel({ kind: "after_completion", everyDays: 3 })).toBe(
      "Every 3 days after done",
    );
    expect(repeatLabel({ kind: "after_completion", everyDays: 1 })).toBe(
      "Every day after done",
    );
  });
});
