import { describe, expect, it } from "vitest";

import {
  accountsNetWorth,
  editPaydaySplit,
  newPaydaySplit,
  withProgress,
} from "./goal-view";
import { formatMonthYear, type MoneyGoal, parseBalanceCents } from "./goals";

const TODAY = "2026-12-11";

function goal(overrides: Partial<MoneyGoal> & { id: string }): MoneyGoal {
  return {
    name: overrides.id,
    targetCents: 200000,
    targetMonth: null,
    color: "#7CC4FF",
    onPayday: true,
    createdOn: "2026-06-01",
    entries: [],
    ...overrides,
  };
}

describe("balances as typed", () => {
  it("reads positive, negative and zero balances", () => {
    expect(parseBalanceCents("1200")).toBe(120000);
    expect(parseBalanceCents("-350.20")).toBe(-35020);
    expect(parseBalanceCents("−350")).toBe(-35000);
    expect(parseBalanceCents("€ 0")).toBe(0);
    expect(parseBalanceCents("0,00")).toBe(0);
  });

  it("rejects what isn't a balance", () => {
    expect(parseBalanceCents("")).toBeNull();
    expect(parseBalanceCents("abc")).toBeNull();
    expect(parseBalanceCents("--5")).toBeNull();
    expect(parseBalanceCents("2000000")).toBeNull();
  });
});

describe("goal months", () => {
  it("formats a month with its year", () => {
    expect(formatMonthYear("2027-09-01")).toBe("Sep 2027");
  });
});

describe("payday split rows", () => {
  it("a new payday suggests for the open payday goals only", () => {
    const goals = withProgress(
      [
        goal({ id: "trip", targetMonth: "2027-09-01" }),
        goal({ id: "off", onPayday: false }),
        goal({
          id: "done",
          targetCents: 10000,
          entries: [
            {
              id: "e1",
              amountCents: 10000,
              occurredOn: "2026-10-01",
              periodId: null,
            },
          ],
        }),
      ],
      TODAY,
    );
    const rows = newPaydaySplit(goals, 40000);
    expect(rows.map((row) => row.id)).toEqual(["trip"]);
    // €2,000 over 9 months: €223 a month, in €10 steps
    expect(rows[0]?.cents).toBe(23000);
    expect(rows[0]?.hint).toBe("€223/mo to make Sep");
  });

  it("editing a salary shows its own split, and hints without it", () => {
    const fund = goal({
      id: "fund",
      targetCents: 500000,
      entries: [
        {
          id: "a",
          amountCents: 300000,
          occurredOn: "2026-09-01",
          periodId: null,
        },
        {
          id: "b",
          amountCents: 25000,
          occurredOn: "2026-11-25",
          periodId: "p1",
        },
      ],
    });
    const rows = editPaydaySplit(
      [fund, goal({ id: "off", onPayday: false })],
      "p1",
      TODAY,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.cents).toBe(25000);
    expect(rows[0]?.hint).toBe("Needs €2,000 more");
  });
});

describe("accounts' net worth", () => {
  it("sums the latest balances", () => {
    const worth = accountsNetWorth(
      [
        {
          id: "bank",
          name: "Bank",
          balances: [
            { balanceCents: 150000, asOf: "2026-12-01" },
            { balanceCents: 100000, asOf: "2026-11-01" },
          ],
        },
        {
          id: "card",
          name: "Card",
          balances: [{ balanceCents: -20000, asOf: "2026-12-05" }],
        },
      ],
      TODAY,
    );
    expect(worth.totalCents).toBe(130000);
    expect(worth.updatedOn).toBe("2026-12-05");
    expect(worth.change).toEqual({ cents: 50000, since: "2026-11-11" });
  });
});
