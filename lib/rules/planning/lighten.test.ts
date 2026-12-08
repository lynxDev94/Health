import { describe, expect, it } from "vitest";

import { lightenedTarget } from "./lighten";

describe("lightenedTarget", () => {
  it("takes the percentage and rounds to 2.5 kg", () => {
    expect(lightenedTarget(100, 70, false)).toBe(70);
    expect(lightenedTarget(72.5, 70, false)).toBe(50);
    expect(lightenedTarget(60, 80, false)).toBe(47.5);
  });

  it("never rounds a light weight to zero or above itself", () => {
    expect(lightenedTarget(2.5, 70, false)).toBe(2.5);
    expect(lightenedTarget(3, 50, false)).toBe(2.5);
  });

  it("drops one kettlebell size", () => {
    expect(lightenedTarget(24, 70, true)).toBe(20);
    expect(lightenedTarget(4, 70, true)).toBe(4);
  });

  it("leaves a missing weight alone", () => {
    expect(lightenedTarget(0, 70, false)).toBe(0);
  });

  it("rejects a percentage outside 50–95", () => {
    expect(() => lightenedTarget(100, 40, false)).toThrow();
    expect(() => lightenedTarget(100, 100, false)).toThrow();
  });
});
