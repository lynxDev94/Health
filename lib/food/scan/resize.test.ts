import { describe, expect, it } from "vitest";

import { fitWithin, MAX_LONG_SIDE } from "./resize";

describe("fitWithin", () => {
  it("scales a large landscape photo so the long side is the maximum", () => {
    expect(fitWithin(4032, 3024)).toEqual({
      width: MAX_LONG_SIDE,
      height: 1176,
    });
  });

  it("scales a portrait photo by its height", () => {
    expect(fitWithin(3024, 4032)).toEqual({
      width: 1176,
      height: MAX_LONG_SIDE,
    });
  });

  it("never scales up", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("keeps at least one pixel", () => {
    expect(fitWithin(10000, 1, 100)).toEqual({ width: 100, height: 1 });
  });
});
