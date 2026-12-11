import { describe, expect, it } from "vitest";

import {
  breakdown,
  changeDirection,
  deltaOf,
  facts,
  type NoteSpend,
  rangePeriods,
  repeatingCharges,
  spendTable,
  trend,
  worthKnowing,
} from "./insights";

const STARTS = [
  "2026-07-25",
  "2026-08-25",
  "2026-09-25",
  "2026-10-25",
  "2026-11-25",
];
const CURRENT = 4;
const TODAY = "2026-12-01";

/** One row per period start (oldest first) for a category. */
function rows(categoryId: string, amounts: readonly number[]) {
  return amounts.map((amountCents, i) => ({
    occurredOn: STARTS[i] ?? "",
    categoryId,
    amountCents,
  }));
}

describe("delta vs usual", () => {
  it("▲ from 15 % up, ▼ from 5 % down, otherwise ≈", () => {
    expect(deltaOf(11500, 10000)).toEqual({ kind: "up", percent: 15 });
    expect(deltaOf(11400, 10000)).toEqual({ kind: "same" });
    expect(deltaOf(9500, 10000)).toEqual({ kind: "down", percent: 5 });
    expect(deltaOf(9600, 10000)).toEqual({ kind: "same" });
  });

  it("nothing usually: same when still nothing, new otherwise", () => {
    expect(deltaOf(0, 0)).toEqual({ kind: "same" });
    expect(deltaOf(500, 0)).toEqual({ kind: "new" });
  });
});

describe("range periods", () => {
  it("this period vs the three before it", () => {
    expect(rangePeriods("this", STARTS, CURRENT, TODAY)).toEqual({
      shown: [4],
      baseline: [1, 2, 3],
    });
  });

  it("last period and 3 periods compare with the three before them", () => {
    expect(rangePeriods("last", STARTS, CURRENT, TODAY)).toEqual({
      shown: [3],
      baseline: [0, 1, 2],
    });
    // The last three finished; only one period before them: no usual.
    expect(rangePeriods("three", STARTS, CURRENT, TODAY)).toEqual({
      shown: [1, 2, 3],
      baseline: null,
    });
  });

  it("12 months: periods started in the last 365 days, no usual", () => {
    expect(rangePeriods("year", STARTS, CURRENT, TODAY)).toEqual({
      shown: [0, 1, 2, 3, 4],
      baseline: null,
    });
    expect(rangePeriods("year", STARTS, CURRENT, "2027-09-01").shown).toEqual([
      2, 3, 4,
    ]);
  });

  it("too little history: nothing to show or no usual", () => {
    expect(rangePeriods("this", STARTS, 1, TODAY)).toEqual({
      shown: [1],
      baseline: null,
    });
    expect(rangePeriods("last", STARTS, 0, TODAY).shown).toEqual([]);
    expect(rangePeriods("this", [], -1, TODAY).shown).toEqual([]);
  });
});

describe("breakdown", () => {
  const categories = [
    { id: "food", limitCents: 30000 },
    { id: "fun", limitCents: null },
  ];

  it("this period: largest first, usual from the same days of the last three", () => {
    const full = spendTable([
      ...rows("food", [0, 0, 0, 0, 12000]),
      ...rows("fun", [0, 0, 0, 0, 2000]),
    ]);
    const sameDays = spendTable([
      ...rows("food", [0, 10000, 10000, 10000, 12000]),
      ...rows("fun", [0, 3000, 3000, 3000, 2000]),
    ]);
    const result = breakdown({
      range: "this",
      starts: STARTS,
      current: CURRENT,
      today: TODAY,
      full,
      sameDays,
      categories,
    });
    expect(result.bars).toEqual([
      {
        categoryId: "food",
        amountCents: 12000,
        limitCents: 30000,
        usualCents: 10000,
        delta: { kind: "up", percent: 20 },
      },
      {
        categoryId: "fun",
        amountCents: 2000,
        limitCents: null,
        usualCents: 3000,
        delta: { kind: "down", percent: 33 },
      },
    ]);
    expect(result.totalCents).toBe(14000);
    expect(result.usualTotalCents).toBe(13000);
  });

  it("a period with no expenses: zero bars, ≈ usual when nothing is usual", () => {
    const result = breakdown({
      range: "this",
      starts: STARTS,
      current: CURRENT,
      today: TODAY,
      full: new Map(),
      sameDays: new Map(),
      categories,
    });
    expect(result.totalCents).toBe(0);
    expect(result.bars.every((bar) => bar.delta?.kind === "same")).toBe(true);
    expect(facts(result)).toEqual({
      top: null,
      overLimit: [],
      vsUsualPercent: null,
    });
  });

  it("over 3 periods the limit and usual are three periods' worth", () => {
    const starts = ["2026-04-25", "2026-05-25", "2026-06-25", ...STARTS];
    const table = spendTable(
      [10000, 10000, 10000, 10000, 10000, 10000, 10000, 0].map((cents, i) => ({
        occurredOn: starts[i] ?? "",
        categoryId: "food",
        amountCents: cents,
      })),
    );
    const result = breakdown({
      range: "three",
      starts,
      current: 7,
      today: TODAY,
      full: table,
      sameDays: new Map(),
      categories: [{ id: "food", limitCents: 9000 }],
    });
    expect(result.bars[0]).toMatchObject({
      amountCents: 30000,
      limitCents: 27000,
      usualCents: 30000,
      delta: { kind: "same" },
    });
  });

  it("facts: top share, over limit, total vs usual", () => {
    const full = spendTable([
      ...rows("food", [0, 0, 0, 0, 33000]),
      ...rows("fun", [0, 0, 0, 0, 67000]),
    ]);
    const sameDays = spendTable([
      ...rows("food", [0, 40000, 40000, 40000, 0]),
      ...rows("fun", [0, 50000, 50000, 50000, 0]),
    ]);
    const result = breakdown({
      range: "this",
      starts: STARTS,
      current: CURRENT,
      today: TODAY,
      full,
      sameDays,
      categories: [
        { id: "food", limitCents: 30000 },
        { id: "fun", limitCents: null },
      ],
    });
    expect(facts(result)).toEqual({
      top: { categoryId: "fun", percent: 67 },
      overLimit: ["food"],
      vsUsualPercent: 11,
    });
  });
});

describe("trend", () => {
  it("the last six periods, the current one partial; change since the first", () => {
    const full = spendTable(rows("heat", [9500, 9000, 12000, 14600, 3000]));
    const result = trend(STARTS, CURRENT, full, "heat");
    expect(result.points.map((point) => point.amountCents)).toEqual([
      9500, 9000, 12000, 14600, 3000,
    ]);
    expect(result.points.at(-1)?.partial).toBe(true);
    expect(result.change).toEqual({ cents: 5100, since: "2026-07-25" });
    expect(changeDirection(5100)).toBe("up");
    expect(changeDirection(-400)).toBe("same");
    expect(changeDirection(-900)).toBe("down");
  });

  it("fewer than two finished periods: no change sentence", () => {
    const full = spendTable(rows("heat", [9500, 9000]));
    expect(trend(STARTS, 1, full, "heat").change).toBeNull();
  });
});

describe("worth knowing", () => {
  const noNotes: NoteSpend[] = [];

  it("comes after three finished periods", () => {
    expect(
      worthKnowing({
        starts: STARTS,
        current: 2,
        full: new Map(),
        sameDays: new Map(),
        categoryIds: ["food"],
        notes: noNotes,
      }),
    ).toBeNull();
  });

  it("fastest-growing: the biggest rise vs the same days, at least 15 % and €10, from a usual of €20", () => {
    const sameDays = spendTable([
      ...rows("food", [0, 10000, 10000, 10000, 0]),
      ...rows("fun", [0, 2000, 2000, 2000, 0]),
      ...rows("car", [0, 100, 100, 100, 0]),
      // day 1: usual €2, now €14 (+600 %): too little to go on
      ...rows("cafe", [0, 200, 200, 200, 0]),
    ]);
    const full = spendTable([
      ...rows("food", [0, 0, 0, 0, 14100]),
      // +50 % but only €10 more
      ...rows("fun", [0, 0, 0, 0, 3000]),
      // +900 % but €9 more
      ...rows("car", [0, 0, 0, 0, 1000]),
      ...rows("cafe", [0, 0, 0, 0, 1400]),
    ]);
    expect(
      worthKnowing({
        starts: STARTS,
        current: CURRENT,
        full,
        sameDays,
        categoryIds: ["food", "fun", "car", "cafe"],
        notes: noNotes,
      }),
    ).toEqual([{ kind: "fastest", categoryId: "fun", percent: 50 }]);
  });

  it("rising: three finished periods in a row, the largest rise", () => {
    const full = spendTable([
      ...rows("heat", [0, 9000, 12000, 14600, 0]),
      ...rows("food", [0, 10000, 10100, 10200, 0]),
      ...rows("car", [0, 5000, 4000, 9000, 0]),
    ]);
    expect(
      worthKnowing({
        starts: STARTS,
        current: CURRENT,
        full,
        sameDays: new Map(),
        categoryIds: ["heat", "food", "car"],
        notes: noNotes,
      }),
    ).toEqual([{ kind: "rising", categoryId: "heat", cents: 5600 }]);
  });

  it("at most three items, in order", () => {
    const full = spendTable([...rows("heat", [0, 9000, 12000, 14600, 20000])]);
    const sameDays = spendTable(rows("heat", [0, 5000, 5000, 5000, 0]));
    const notes: NoteSpend[] = [3, 4].map((i) => note(i, "netflix", 1299));
    const result = worthKnowing({
      starts: STARTS,
      current: CURRENT,
      full,
      sameDays,
      categoryIds: ["heat"],
      notes,
    });
    expect(result?.map((item) => item.kind)).toEqual([
      "fastest",
      "rising",
      "repeating",
    ]);
  });
});

function note(
  period: number,
  key: string,
  cents: number,
  charges = 1,
  maxCents = cents,
): NoteSpend {
  return {
    periodStart: STARTS[period] ?? "",
    noteKey: key,
    note: key,
    categoryId: "subs",
    charges,
    minCents: cents,
    maxCents,
  };
}

describe("repeating charges", () => {
  it("once per period in two or more consecutive periods, within ±10 %", () => {
    const result = repeatingCharges(
      [
        note(2, "netflix", 1299),
        note(3, "netflix", 1299),
        note(4, "netflix", 1299),
        note(3, "spotify", 1099),
        note(4, "spotify", 1199),
      ],
      STARTS,
      CURRENT,
    );
    expect(result).toEqual({
      kind: "repeating",
      charges: [
        { note: "netflix", categoryId: "subs", amountCents: 1299 },
        { note: "spotify", categoryId: "subs", amountCents: 1199 },
      ],
      monthlyCents: 2498,
    });
  });

  it("not weekly shopping at one place (more than once per period)", () => {
    expect(
      repeatingCharges(
        [note(3, "rimi", 2000, 4, 4000), note(4, "rimi", 2100, 3, 3900)],
        STARTS,
        CURRENT,
      ),
    ).toBeNull();
  });

  it("not once, not with a gap, not when amounts differ by more than 10 %", () => {
    expect(
      repeatingCharges([note(4, "gym", 3000)], STARTS, CURRENT),
    ).toBeNull();
    expect(
      repeatingCharges(
        [note(2, "gym", 3000), note(4, "gym", 3000)],
        STARTS,
        CURRENT,
      ),
    ).toBeNull();
    expect(
      repeatingCharges(
        [note(3, "gym", 3000), note(4, "gym", 3400)],
        STARTS,
        CURRENT,
      ),
    ).toBeNull();
  });

  it("still counts before this period's charge, stops counting once it ended", () => {
    // Charged in the last two finished periods, not yet this period.
    expect(
      repeatingCharges(
        [note(2, "gym", 3000), note(3, "gym", 3000)],
        STARTS,
        CURRENT,
      )?.monthlyCents,
    ).toBe(3000);
    // Ended two periods ago.
    expect(
      repeatingCharges(
        [note(1, "gym", 3000), note(2, "gym", 3000)],
        STARTS,
        CURRENT,
      ),
    ).toBeNull();
  });
});
