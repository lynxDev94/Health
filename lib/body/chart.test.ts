import { describe, expect, it } from "vitest";

import { chartGeometry } from "./chart";

describe("chartGeometry", () => {
  it("places points by day, so a skipped week leaves a gap", () => {
    const g = chartGeometry({
      weights: [110, 109, 108],
      days: [0, 7, 21],
      target: null,
      width: 320,
      height: 120,
    });
    expect(g.points.map((p) => p.x)).toEqual([10, 110, 310]);
  });

  it("spreads points across the width, heaviest at the top", () => {
    const g = chartGeometry({
      weights: [110, 109, 108],
      target: { from: 110, to: 108.5 },
      width: 320,
      height: 120,
    });
    expect(g.points).toEqual([
      { x: 10, y: 20 },
      { x: 160, y: 60 },
      { x: 310, y: 100 },
    ]);
    expect(g.target).toEqual([
      { x: 10, y: 20 },
      { x: 310, y: 80 },
    ]);
  });

  it("handles one point and no data", () => {
    expect(
      chartGeometry({ weights: [80], target: null, width: 320, height: 120 })
        .points,
    ).toEqual([{ x: 10, y: 20 }]);
    expect(
      chartGeometry({ weights: [], target: null, width: 320, height: 120 })
        .points,
    ).toEqual([]);
  });
});
