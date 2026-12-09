import { describe, expect, it } from "vitest";

import { editWindow, isInEditWindow } from "./edit-window";

describe("editWindow", () => {
  it("runs from 30 days back to today", () => {
    expect(editWindow("2026-12-09")).toEqual({
      min: "2026-11-09",
      max: "2026-12-09",
    });
  });

  it("accepts the edges and nothing outside them", () => {
    expect(isInEditWindow("2026-12-09", "2026-12-09")).toBe(true);
    expect(isInEditWindow("2026-11-09", "2026-12-09")).toBe(true);
    expect(isInEditWindow("2026-11-08", "2026-12-09")).toBe(false);
    expect(isInEditWindow("2026-12-10", "2026-12-09")).toBe(false);
  });
});
