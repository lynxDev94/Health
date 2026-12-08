import { describe, expect, it } from "vitest";

import { loadStatus } from "./load-status";

describe("loadStatus", () => {
  it("compares with last week when it has load", () => {
    expect(loadStatus({ projected: 810, lastWeek: 600, target: 650 })).toEqual({
      level: "high",
      basis: "last_week",
      changePct: 35,
    });
  });

  it("is normal within ±20% of last week", () => {
    expect(loadStatus({ projected: 720, lastWeek: 600, target: 0 }).level).toBe(
      "normal",
    );
    expect(loadStatus({ projected: 480, lastWeek: 600, target: 0 }).level).toBe(
      "normal",
    );
  });

  it("is low more than 20% under last week", () => {
    expect(loadStatus({ projected: 300, lastWeek: 600, target: 650 })).toEqual({
      level: "low",
      basis: "last_week",
      changePct: -50,
    });
  });

  it("falls back to the target when last week is empty", () => {
    expect(loadStatus({ projected: 500, lastWeek: 0, target: 650 })).toEqual({
      level: "low",
      basis: "target",
      changePct: -23,
    });
    expect(loadStatus({ projected: 650, lastWeek: 0, target: 650 }).level).toBe(
      "normal",
    );
  });

  it("uses the target while the week before isn't over", () => {
    expect(loadStatus({ projected: 900, lastWeek: null, target: 650 })).toEqual(
      {
        level: "high",
        basis: "target",
        changePct: 38,
      },
    );
  });

  it("is normal with nothing to compare against", () => {
    expect(loadStatus({ projected: 200, lastWeek: 0, target: 0 })).toEqual({
      level: "normal",
      basis: "target",
      changePct: 0,
    });
  });

  it("rejects negative loads", () => {
    expect(() => loadStatus({ projected: -1, lastWeek: 0, target: 0 })).toThrow(
      RangeError,
    );
  });
});
