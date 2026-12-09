import { describe, expect, it } from "vitest";

import { userToday } from "./user-today";

describe("userToday", () => {
  it("applies the user's zone and day start", () => {
    // 01:30 in Vilnius on Wednesday 2026-12-09.
    const now = new Date(Date.UTC(2026, 11, 8, 23, 30));
    expect(
      userToday({ timezone: "Europe/Vilnius", dayStartHour: 4 }, now),
    ).toBe("2026-12-08");
    expect(
      userToday({ timezone: "Europe/Vilnius", dayStartHour: 0 }, now),
    ).toBe("2026-12-09");
  });
});
