import { describe, expect, it } from "vitest";

import type { SwapOption } from "@/lib/rules/planning/swap-options";

import {
  type RowVerdict,
  closestSwapMinutes,
  swapRows,
  swapSubtitle,
  verdictAt,
} from "./swap-rows";

const gymRoutine: SwapOption = {
  key: "routine:r1",
  kind: "routine",
  routineId: "r1",
  type: "gym",
  label: "Push A",
  families: ["push"],
  exerciseCount: 5,
};

describe("swapSubtitle", () => {
  it("starts with where the session can be done", () => {
    expect(swapSubtitle(gymRoutine, null)).toBe("Gym · 5 exercises");
    expect(
      swapSubtitle(
        {
          key: "type:kettlebell",
          kind: "type",
          type: "kettlebell",
          label: "Kettlebell",
        },
        null,
      ),
    ).toBe("Home · Timer session");
    expect(
      swapSubtitle(
        {
          key: "type:youtube",
          kind: "type",
          type: "youtube",
          label: "YouTube",
        },
        null,
      ),
    ).toBe("Home · A YouTube class");
    expect(
      swapSubtitle(
        {
          key: "type:follow_along",
          kind: "type",
          type: "follow_along",
          label: "Follow-along",
        },
        null,
      ),
    ).toBe("Anywhere · Yoga, stretching or mobility video");
    expect(
      swapSubtitle(
        { key: "type:boxing", kind: "type", type: "boxing", label: "Boxing" },
        null,
      ),
    ).toBe("Anywhere · Timer session");
  });

  it("names the day a moved session goes to", () => {
    expect(
      swapSubtitle(
        { key: "move", kind: "move", toDate: "2026-12-11", label: "Move it" },
        "2026-12-11",
      ),
    ).toBe("Rest today, train Friday");
  });
});

describe("swapRows", () => {
  const ok: RowVerdict = {
    ok: true,
    verdict: "ok",
    summary: "The week stays on track.",
    lines: [],
    changes: [],
    changeDay: null,
  };

  it("has a verdict per length for sessions and one for rest", () => {
    const calls: [string, number][] = [];
    const rows = swapRows(
      [gymRoutine, { key: "rest", kind: "rest", label: "Rest" }],
      null,
      (choice, minutes) => {
        calls.push([choice.kind, minutes]);
        return ok;
      },
      45,
    );
    const [session, rest] = rows;
    expect(session?.timed && Object.keys(session.byMinutes)).toEqual([
      "20",
      "35",
      "45",
      "60",
    ]);
    expect(session?.choice).toEqual({ kind: "routine", routineId: "r1" });
    expect(rest?.timed === false && rest.verdict).toEqual(ok);
    expect(verdictAt(rest!, 20)).toBe(ok);
    expect(calls).toHaveLength(5);
  });
});

describe("closestSwapMinutes", () => {
  it("snaps any length to an offered one", () => {
    expect(closestSwapMinutes(50)).toBe(45);
    expect(closestSwapMinutes(90)).toBe(60);
    expect(closestSwapMinutes(null)).toBe(45);
  });
});
