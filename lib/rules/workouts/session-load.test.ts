import { describe, expect, it } from "vitest";

import { sessionLoad } from "./session-load";

describe("sessionLoad", () => {
  it("is RPE × minutes", () => {
    expect(sessionLoad({ rpe: 7, durationSeconds: 60 * 60 })).toBe(420);
    expect(sessionLoad({ rpe: 8, durationSeconds: 45 * 60 + 30 })).toBe(364);
  });

  it("is 0 for a zero-length session", () => {
    expect(sessionLoad({ rpe: 5, durationSeconds: 0 })).toBe(0);
  });

  it("rejects an RPE outside 1–10", () => {
    expect(() => sessionLoad({ rpe: 11, durationSeconds: 60 })).toThrow();
    expect(() => sessionLoad({ rpe: 0, durationSeconds: 60 })).toThrow();
  });
});
