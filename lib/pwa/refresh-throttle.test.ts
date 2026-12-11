import { describe, expect, it } from "vitest";

import { refreshOnReturn, shouldRefresh } from "./refresh-throttle";

describe("shouldRefresh", () => {
  it("refreshes only after a minute away", () => {
    expect(shouldRefresh(59_999, 0)).toBe(false);
    expect(shouldRefresh(60_000, 0)).toBe(true);
  });
});

describe("refreshOnReturn", () => {
  const sameDay = {
    renderedDay: "2026-12-12",
    currentDay: "2026-12-12",
    online: true,
  };

  it("refreshes on a new day, even after a quick switch or a focus", () => {
    const newDay = { ...sameDay, currentDay: "2026-12-13" };
    expect(refreshOnReturn({ ...newDay, hiddenAtMs: 0, nowMs: 5_000 })).toBe(
      true,
    );
    expect(refreshOnReturn({ ...newDay, hiddenAtMs: null, nowMs: 0 })).toBe(
      true,
    );
  });

  it("on the same day, only after a minute hidden", () => {
    expect(refreshOnReturn({ ...sameDay, hiddenAtMs: 0, nowMs: 59_999 })).toBe(
      false,
    );
    expect(refreshOnReturn({ ...sameDay, hiddenAtMs: 0, nowMs: 60_000 })).toBe(
      true,
    );
    expect(
      refreshOnReturn({ ...sameDay, hiddenAtMs: null, nowMs: 600_000 }),
    ).toBe(false);
  });

  it("never offline", () => {
    expect(
      refreshOnReturn({
        ...sameDay,
        currentDay: "2026-12-13",
        online: false,
        hiddenAtMs: 0,
        nowMs: 600_000,
      }),
    ).toBe(false);
  });
});
