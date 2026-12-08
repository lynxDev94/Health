import { describe, expect, it } from "vitest";

import { type MissedCandidate, missedDay } from "./missed";

function day(
  date: string,
  extra: Partial<MissedCandidate> = {},
): MissedCandidate {
  return {
    id: `p-${date}`,
    date,
    type: "gym",
    status: "planned",
    missedHandledAt: null,
    ...extra,
  };
}

// Wednesday 2026-12-09.
const TODAY = "2026-12-09";

describe("missedDay", () => {
  it("returns the most recent unanswered missed training day this week", () => {
    expect(
      missedDay({
        planned: [day("2026-12-07"), day("2026-12-08"), day("2026-12-09")],
        finished: [],
        today: TODAY,
      })?.date,
    ).toBe("2026-12-08");
  });

  it("skips rest, skipped, moved, answered and done days", () => {
    expect(
      missedDay({
        planned: [
          day("2026-12-07", { missedHandledAt: "2026-12-08T08:00:00Z" }),
          day("2026-12-08", { type: null }),
          day("2026-12-06", { status: "skipped" }),
        ],
        finished: [],
        today: TODAY,
      }),
    ).toBeNull();
    expect(
      missedDay({
        planned: [day("2026-12-07"), day("2026-12-08")],
        finished: [
          { date: "2026-12-08", plannedSessionId: null },
          { date: "2026-12-09", plannedSessionId: "p-2026-12-07" },
        ],
        today: TODAY,
      }),
    ).toBeNull();
  });

  it("ignores last week, except yesterday on a Monday", () => {
    expect(
      missedDay({ planned: [day("2026-12-05")], finished: [], today: TODAY }),
    ).toBeNull();
    expect(
      missedDay({
        planned: [day("2026-12-05"), day("2026-12-06")],
        finished: [],
        today: "2026-12-07",
      })?.date,
    ).toBe("2026-12-06");
  });
});
