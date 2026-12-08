import { describe, expect, it } from "vitest";

import { loadStatusText } from "./load-text";

describe("loadStatusText", () => {
  it.each([
    [{ level: "normal", basis: "last_week", changePct: 12 }, "Normal"],
    [
      { level: "high", basis: "last_week", changePct: 35 },
      "High (↑35% vs last week)",
    ],
    [
      { level: "low", basis: "last_week", changePct: -40 },
      "Low (↓40% vs last week)",
    ],
    [
      { level: "high", basis: "target", changePct: 38 },
      "High (38% over your target)",
    ],
    [
      { level: "low", basis: "target", changePct: -23 },
      "Low (23% under your target)",
    ],
  ] as const)("%o -> %s", (status, text) => {
    expect(loadStatusText(status)).toBe(text);
  });
});
