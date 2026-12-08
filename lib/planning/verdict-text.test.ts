import { describe, expect, it } from "vitest";

import type { SwapResult } from "@/lib/rules/planning/swap-verdict";

import { changeText, checkLines, verdictSummary } from "./verdict-text";

const base: SwapResult = {
  verdict: "ok",
  checks: [
    { key: "load", status: "ok", projected: 612, target: 650 },
    { key: "patterns", status: "ok", short: [] },
    { key: "recovery", status: "ok", issues: [] },
  ],
  changes: [],
};

describe("verdict text", () => {
  it("describes each check", () => {
    expect(checkLines(base).map((l) => l.detail)).toEqual([
      "612 of 650 · on target",
      "every group hits its target",
      "no muscle group twice within 48 h",
    ]);
  });

  it("names the problem in a bad verdict", () => {
    const result: SwapResult = {
      ...base,
      verdict: "bad",
      checks: [
        base.checks[0],
        base.checks[1],
        {
          key: "recovery",
          status: "bad",
          issues: [{ date: "2026-12-08", family: "push", withDone: true }],
        },
      ],
    };
    expect(verdictSummary(result)).toBe(
      "Recovery: Push within 48 h of Tuesday (already done).",
    );
  });

  it("writes the suggested change", () => {
    expect(
      changeText({
        kind: "lighten",
        date: "2026-12-12",
        plannedSessionId: "p",
        family: "hinge",
        intensityPct: 70,
      }),
    ).toBe(
      "Saturday: train legs (hinge) lighter, at about 70 %. The rest of that day stays.",
    );
  });
});
