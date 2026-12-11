import { describe, expect, it } from "vitest";

import {
  goalProgress,
  monthBefore,
  monthlyNeedCents,
  monthsLeft,
  netWorth,
  suggestSplit,
} from "./goals";

const TODAY = "2026-12-11";

describe("goal progress", () => {
  it("monthly need: what's left ÷ months left, whole euros up (24d: €2,000 by Sep → €223)", () => {
    const progress = goalProgress(
      {
        targetCents: 200000,
        targetMonth: "2027-09-01",
        createdOn: TODAY,
        entries: [],
      },
      TODAY,
    );
    expect(monthsLeft(TODAY, "2027-09-01")).toBe(9);
    expect(progress.monthlyNeedCents).toBe(22300);
    expect(progress.percent).toBe(0);
    expect(progress.reachedOn).toBeNull();
  });

  it("months left is at least 1 (the target month itself, or past it)", () => {
    expect(monthsLeft(TODAY, "2026-12-01")).toBe(1);
    expect(monthsLeft(TODAY, "2026-10-01")).toBe(1);
    expect(
      goalProgress(
        {
          targetCents: 50000,
          targetMonth: "2026-12-01",
          createdOn: "2026-06-01",
          entries: [{ amountCents: 20000, occurredOn: "2026-07-01" }],
        },
        TODAY,
      ).monthlyNeedCents,
    ).toBe(30000);
  });

  it("on track: saved at least the straight-line share since it was made", () => {
    const goal = {
      targetCents: 120000,
      targetMonth: "2027-11-01",
      createdOn: "2026-12-01",
    };
    // ~10 of 364 days gone: share ≈ €33
    expect(
      goalProgress(
        { ...goal, entries: [{ amountCents: 4000, occurredOn: TODAY }] },
        TODAY,
      ).onTrack,
    ).toBe(true);
    expect(
      goalProgress(
        { ...goal, entries: [{ amountCents: 100, occurredOn: TODAY }] },
        "2027-06-01",
      ).onTrack,
    ).toBe(false);
  });

  it("no date: no monthly need, no on track", () => {
    const progress = goalProgress(
      {
        targetCents: 500000,
        targetMonth: null,
        createdOn: "2026-01-01",
        entries: [{ amountCents: 310000, occurredOn: "2026-05-01" }],
      },
      TODAY,
    );
    expect(progress).toEqual({
      savedCents: 310000,
      percent: 62,
      reachedOn: null,
      monthlyNeedCents: null,
      onTrack: null,
    });
  });

  it("reached: the day the running total got there, unless taken out again", () => {
    const entries = [
      { amountCents: 60000, occurredOn: "2026-02-25" },
      { amountCents: 60000, occurredOn: "2026-03-25" },
      { amountCents: 5000, occurredOn: "2026-04-25" },
    ];
    const base = {
      targetCents: 120000,
      targetMonth: "2026-06-01",
      createdOn: "2026-01-01",
    };
    const reached = goalProgress({ ...base, entries }, TODAY);
    expect(reached.reachedOn).toBe("2026-03-25");
    expect(reached.percent).toBe(100);
    expect(reached.monthlyNeedCents).toBe(0);
    expect(reached.onTrack).toBe(true);
    const takenOut = goalProgress(
      {
        ...base,
        entries: [
          ...entries,
          { amountCents: -10000, occurredOn: "2026-05-01" },
        ],
      },
      TODAY,
    );
    expect(takenOut.reachedOn).toBeNull();
    expect(takenOut.savedCents).toBe(115000);
  });
});

describe("payday split", () => {
  it("dated goals get their need, undated ones last payday's, in €10 steps", () => {
    const split = suggestSplit(40000, [
      {
        id: "fund",
        targetCents: 500000,
        savedCents: 310000,
        monthlyNeedCents: null,
        lastPaydayCents: 25000,
      },
      {
        id: "trip",
        targetCents: 200000,
        savedCents: 0,
        monthlyNeedCents: 22300,
        lastPaydayCents: null,
      },
      {
        id: "new",
        targetCents: 10000,
        savedCents: 0,
        monthlyNeedCents: null,
        lastPaydayCents: null,
      },
    ]);
    // trip €223 → €230 but only €150 fits after the fund's €250
    expect([...split]).toEqual([
      ["fund", 25000],
      ["trip", 15000],
      ["new", 0],
    ]);
  });

  it("never more than a goal still needs; reached goals get nothing", () => {
    const split = suggestSplit(100000, [
      {
        id: "almost",
        targetCents: 100000,
        savedCents: 96500,
        monthlyNeedCents: 20000,
        lastPaydayCents: null,
      },
      {
        id: "done",
        targetCents: 5000,
        savedCents: 5000,
        monthlyNeedCents: null,
        lastPaydayCents: 5000,
      },
    ]);
    expect([...split]).toEqual([
      ["almost", 4000],
      ["done", 0],
    ]);
  });

  it("no savings: nothing", () => {
    expect([
      ...suggestSplit(0, [
        {
          id: "a",
          targetCents: 1000,
          savedCents: 0,
          monthlyNeedCents: 500,
          lastPaydayCents: null,
        },
      ]),
    ]).toEqual([["a", 0]]);
  });
});

describe("net worth", () => {
  it("latest balance per account; change vs a month ago over accounts known then", () => {
    const result = netWorth(
      ["bank", "save", "cash", "new"],
      [
        { accountId: "bank", balanceCents: 200000, asOf: "2026-11-01" },
        { accountId: "bank", balanceCents: 230000, asOf: "2026-12-01" },
        { accountId: "save", balanceCents: 600000, asOf: "2026-10-20" },
        { accountId: "save", balanceCents: 602000, asOf: "2026-12-01" },
        { accountId: "cash", balanceCents: 13000, asOf: "2026-11-30" },
        { accountId: "new", balanceCents: 50000, asOf: "2026-12-05" },
        // a future-dated row doesn't count yet
        { accountId: "bank", balanceCents: 1, asOf: "2026-12-20" },
      ],
      TODAY,
    );
    expect(result.totalCents).toBe(230000 + 602000 + 13000 + 50000);
    expect(result.updatedOn).toBe("2026-12-05");
    // bank +300, savings +20; cash and new had no balance by 11 Nov
    expect(result.change).toEqual({ cents: 32000, since: "2026-11-11" });
  });

  it("no balances: zero, no change; a deleted account isn't listed", () => {
    expect(
      netWorth(
        ["a"],
        [{ accountId: "gone", balanceCents: 5000, asOf: "2026-01-01" }],
        TODAY,
      ),
    ).toEqual({ totalCents: 0, updatedOn: null, change: null });
  });

  it("a month before, in short months", () => {
    expect(monthBefore("2027-03-31")).toBe("2027-02-28");
    expect(monthBefore("2027-01-15")).toBe("2026-12-15");
  });
});

describe("review cases", () => {
  it("monthly need: what is left over the months left, whole euros up", () => {
    expect(monthlyNeedCents(200000, 0, "2027-09-01", TODAY)).toBe(22300);
    expect(monthlyNeedCents(200000, 250000, "2027-09-01", TODAY)).toBe(0);
    expect(monthlyNeedCents(10000, 0, "2026-12-01", TODAY)).toBe(10000);
  });

  it("a goal taken below zero shows 0 %, and re-reaching sets a new day", () => {
    const below = goalProgress(
      {
        targetCents: 10000,
        targetMonth: null,
        createdOn: "2026-01-01",
        entries: [
          { amountCents: 5000, occurredOn: "2026-02-01" },
          { amountCents: -8000, occurredOn: "2026-03-01" },
        ],
      },
      TODAY,
    );
    expect(below.savedCents).toBe(-3000);
    expect(below.percent).toBe(0);
    const again = goalProgress(
      {
        targetCents: 10000,
        targetMonth: null,
        createdOn: "2026-01-01",
        entries: [
          { amountCents: 10000, occurredOn: "2026-02-01" },
          { amountCents: -5000, occurredOn: "2026-03-01" },
          { amountCents: 5000, occurredOn: "2026-04-01" },
        ],
      },
      TODAY,
    );
    expect(again.reachedOn).toBe("2026-04-01");
  });

  it("savings below one €10 step suggest nothing", () => {
    const split = suggestSplit(900, [
      {
        id: "a",
        targetCents: 100000,
        savedCents: 0,
        monthlyNeedCents: 5000,
        lastPaydayCents: null,
      },
    ]);
    expect(split.get("a")).toBe(0);
  });
});
