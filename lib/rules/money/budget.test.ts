import { describe, expect, it } from "vitest";

import {
  currentPeriodIndex,
  dayOfPeriod,
  daysUntilPayday,
  type Expense,
  expectedPayday,
  salaryDateBounds,
  finishedPeriodCount,
  leftCents,
  paydayOnOrAfter,
  periodEnd,
  plannedCents,
  safePerDayCents,
  salaryDue,
  showSetLimitsCard,
  sortPeriods,
  spentBetween,
  spentByCategory,
  stepLimitCents,
  suggestedLimitCents,
  usualByCategory,
} from "./budget";

const expense = (
  amountCents: number,
  categoryId: string,
  occurredOn: string,
): Expense => ({ amountCents, categoryId, occurredOn });

describe("planned and left", () => {
  it("planned is salary minus savings", () => {
    expect(plannedCents({ salaryCents: 260000, savingsCents: 40000 })).toBe(
      220000,
    );
  });

  it("left goes negative when spending passes the plan", () => {
    expect(leftCents(220000, 96000)).toBe(124000);
    expect(leftCents(220000, 224000)).toBe(-4000);
  });

  it("a period with no expenses has spent nothing and everything left", () => {
    const spent = spentBetween([], "2026-12-05", null);
    expect(spent).toBe(0);
    expect(leftCents(220000, spent)).toBe(220000);
    expect(spentByCategory([], "2026-12-05", null).size).toBe(0);
  });
});

describe("periods", () => {
  const periods = sortPeriods([
    { startDate: "2026-12-05" },
    { startDate: "2026-10-03" },
    { startDate: "2026-11-05" },
  ]);

  it("sorts oldest first and finds the current one", () => {
    expect(periods.map((p) => p.startDate)).toEqual([
      "2026-10-03",
      "2026-11-05",
      "2026-12-05",
    ]);
    expect(currentPeriodIndex(periods, "2026-12-11")).toBe(2);
    expect(currentPeriodIndex(periods, "2026-11-20")).toBe(1);
    expect(currentPeriodIndex(periods, "2026-09-01")).toBe(-1);
  });

  it("a period ends where the next starts; the latest is open", () => {
    expect(periodEnd(periods, 0)).toBe("2026-11-05");
    expect(periodEnd(periods, 2)).toBeNull();
    expect(finishedPeriodCount(periods)).toBe(2);
    expect(finishedPeriodCount([])).toBe(0);
  });

  it("counts the start date as day 1", () => {
    expect(dayOfPeriod("2026-12-05", "2026-12-05")).toBe(1);
    expect(dayOfPeriod("2026-12-05", "2026-12-10")).toBe(6);
  });

  it("spending counts from the start day up to (not including) the next start", () => {
    const expenses = [
      expense(1000, "a", "2026-11-04"),
      expense(2000, "a", "2026-11-05"),
      expense(3000, "b", "2026-12-04"),
      expense(4000, "a", "2026-12-05"),
    ];
    expect(spentBetween(expenses, "2026-11-05", "2026-12-05")).toBe(5000);
    expect(
      Object.fromEntries(spentByCategory(expenses, "2026-11-05", "2026-12-05")),
    ).toEqual({ a: 2000, b: 3000 });
  });
});

describe("expected payday", () => {
  it("before any period: the next usual payday", () => {
    expect(expectedPayday([], 25, "2026-12-11")).toBe("2026-12-25");
    expect(expectedPayday([], 5, "2026-12-11")).toBe("2027-01-05");
  });

  it("the 31st in a short month is that month's last day", () => {
    expect(paydayOnOrAfter(31, "2027-02-01")).toBe("2027-02-28");
    expect(paydayOnOrAfter(31, "2028-02-01")).toBe("2028-02-29");
    expect(paydayOnOrAfter(31, "2026-04-15")).toBe("2026-04-30");
    expect(expectedPayday(["2027-01-31"], 31, "2027-02-10")).toBe("2027-02-28");
  });

  it("a salary that came early (Friday before a weekend payday) still expects next month", () => {
    // Payday the 25th; it arrived Friday 23 Jan, so the next one is 25 Feb, not 25 Jan.
    expect(expectedPayday(["2027-01-23"], 25, "2027-01-24")).toBe("2027-02-25");
  });

  it("a first period started mid-cycle expects this month's payday", () => {
    // Set up on 15 Dec with payday the 25th: the next salary is 25 Dec, not 25 Jan.
    expect(expectedPayday(["2026-12-15"], 25, "2026-12-16")).toBe("2026-12-25");
    // Started on the payday itself: the next month's.
    expect(expectedPayday(["2026-12-25"], 25, "2026-12-26")).toBe("2027-01-25");
  });

  it("a late salary moves the next one by the usual payday, not by the delay", () => {
    expect(expectedPayday(["2026-11-28"], 25, "2026-12-01")).toBe("2026-12-25");
  });

  it("with two or more finished periods it follows their typical length", () => {
    // Every four weeks.
    expect(
      expectedPayday(
        ["2026-09-18", "2026-10-16", "2026-11-13"],
        15,
        "2026-11-20",
      ),
    ).toBe("2026-12-11");
    // Last three lengths only: 31, 30, 31 → 31 (the older 20-day one is ignored).
    expect(
      expectedPayday(
        ["2026-07-15", "2026-08-04", "2026-09-04", "2026-10-04", "2026-11-04"],
        4,
        "2026-11-10",
      ),
    ).toBe("2026-12-05");
  });

  it("one finished period isn't enough to trust its length", () => {
    // A first period that started mid-month (set up on the 10th).
    expect(expectedPayday(["2026-11-10", "2026-11-25"], 25, "2026-12-01")).toBe(
      "2026-12-25",
    );
  });
});

describe("salary date bounds", () => {
  const periods = [
    { startDate: "2026-10-24" },
    { startDate: "2026-11-25" },
    { startDate: "2026-12-05" },
  ];

  it("keeps a salary between its neighbours", () => {
    expect(salaryDateBounds(periods, 1, "2026-12-11")).toEqual({
      min: "2026-10-25",
      max: "2026-12-04",
    });
  });

  it("a single salary: anything up to today", () => {
    expect(
      salaryDateBounds([{ startDate: "2026-12-01" }], 0, "2026-12-11"),
    ).toEqual({
      min: null,
      max: "2026-12-11",
    });
  });

  it("next salary today: up to yesterday; previous yesterday: from today", () => {
    const tight = [{ startDate: "2026-12-10" }, { startDate: "2026-12-11" }];
    expect(salaryDateBounds(tight, 0, "2026-12-11").max).toBe("2026-12-10");
    expect(salaryDateBounds(tight, 1, "2026-12-11")).toEqual({
      min: "2026-12-11",
      max: "2026-12-11",
    });
  });

  it("the first has no lower bound; the latest stops at today", () => {
    expect(salaryDateBounds(periods, 0, "2026-12-11")).toEqual({
      min: null,
      max: "2026-11-24",
    });
    expect(salaryDateBounds(periods, 2, "2026-12-11")).toEqual({
      min: "2026-11-26",
      max: "2026-12-11",
    });
  });
});

describe("safe per day", () => {
  it("splits what's left over the days to payday", () => {
    expect(daysUntilPayday("2026-12-10", "2027-01-03")).toBe(24);
    expect(safePerDayCents(124000, "2026-12-10", "2027-01-03")).toBe(5166);
  });

  it("is at least one day, also when the salary is late", () => {
    expect(daysUntilPayday("2026-12-25", "2026-12-25")).toBe(1);
    expect(daysUntilPayday("2026-12-28", "2026-12-25")).toBe(1);
    expect(safePerDayCents(3000, "2026-12-28", "2026-12-25")).toBe(3000);
  });

  it("is hidden when nothing is left", () => {
    expect(safePerDayCents(0, "2026-12-10", "2027-01-03")).toBeNull();
    expect(safePerDayCents(-4000, "2026-12-10", "2027-01-03")).toBeNull();
  });

  it("the salary banner shows from the expected payday on", () => {
    expect(salaryDue("2026-12-24", "2026-12-25")).toBe(false);
    expect(salaryDue("2026-12-25", "2026-12-25")).toBe(true);
    expect(salaryDue("2026-12-29", "2026-12-25")).toBe(true);
  });
});

describe("usual spending and limits", () => {
  const periods = [
    { startDate: "2026-09-05" },
    { startDate: "2026-10-05" },
    { startDate: "2026-11-05" },
    { startDate: "2026-12-05" },
  ];

  it("is null with fewer than 3 finished periods", () => {
    expect(usualByCategory(periods.slice(0, 3), [], ["a"])).toBeNull();
    expect(usualByCategory([], [], ["a"])).toBeNull();
  });

  it("averages the last 3 finished periods; a period without spending counts as 0", () => {
    const expenses = [
      expense(30000, "a", "2026-09-10"),
      expense(28000, "a", "2026-10-10"),
      expense(29000, "a", "2026-11-10"),
      expense(9000, "b", "2026-10-20"),
      // the open period doesn't count
      expense(99900, "a", "2026-12-06"),
    ];
    const usual = usualByCategory(periods, expenses, ["a", "b", "c"]);
    expect(Object.fromEntries(usual ?? [])).toEqual({
      a: 29000,
      b: 3000,
      c: 0,
    });
  });

  it("uses only the last 3 finished periods", () => {
    const more = [{ startDate: "2026-08-05" }, ...periods];
    const usual = usualByCategory(
      more,
      [expense(90000, "a", "2026-08-10"), expense(3000, "a", "2026-11-10")],
      ["a"],
    );
    expect(usual?.get("a")).toBe(1000);
  });

  it("suggests usual + 5 %, rounded up to the next €10, at least €10", () => {
    expect(suggestedLimitCents(29000)).toBe(31000);
    expect(suggestedLimitCents(28500)).toBe(30000);
    expect(suggestedLimitCents(4700)).toBe(5000);
    expect(suggestedLimitCents(20000)).toBe(21000);
    expect(suggestedLimitCents(0)).toBe(1000);
  });

  it("steps limits by €10 onto the €10 grid, never below €10", () => {
    expect(stepLimitCents(30000, 1)).toBe(31000);
    expect(stepLimitCents(30500, 1)).toBe(31000);
    expect(stepLimitCents(30500, -1)).toBe(30000);
    expect(stepLimitCents(1000, -1)).toBe(1000);
  });

  it("shows the Set limits card after 3 finished periods, unless snoozed or all limited", () => {
    const base = {
      finishedPeriods: 3,
      anyWithoutLimit: true,
      hiddenUntil: null,
      today: "2026-12-11",
    };
    expect(showSetLimitsCard(base)).toBe(true);
    expect(showSetLimitsCard({ ...base, finishedPeriods: 2 })).toBe(false);
    expect(showSetLimitsCard({ ...base, anyWithoutLimit: false })).toBe(false);
    expect(showSetLimitsCard({ ...base, hiddenUntil: "2027-01-10" })).toBe(
      false,
    );
    expect(showSetLimitsCard({ ...base, hiddenUntil: "2026-12-11" })).toBe(
      true,
    );
  });
});
