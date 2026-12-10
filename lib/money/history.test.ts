import { describe, expect, it } from "vitest";

import { groupByDay, type HistoryItem } from "./history";

const tx = (
  id: string,
  kind: "expense" | "income",
  amountCents: number,
  occurredOn: string,
  createdAt: string,
): HistoryItem => ({
  type: "transaction",
  id,
  kind,
  amountCents,
  occurredOn,
  createdAt,
});

describe("groupByDay", () => {
  it("groups by day, newest day and newest entry first, with expense totals", () => {
    const groups = groupByDay([
      tx("a", "expense", 2340, "2026-12-11", "2026-12-11T10:40:00Z"),
      tx("b", "expense", 1800, "2026-12-11", "2026-12-11T12:15:00Z"),
      tx("c", "income", 5000, "2026-12-09", "2026-12-09T09:00:00Z"),
      tx("d", "expense", 4800, "2026-12-09", "2026-12-09T08:00:00Z"),
      {
        type: "salary",
        id: "p",
        amountCents: 260000,
        occurredOn: "2026-12-09",
      },
    ]);
    expect(groups.map((g) => [g.date, g.spentCents])).toEqual([
      ["2026-12-11", 4140],
      ["2026-12-09", 4800],
    ]);
    expect(groups[0]?.items.map((i) => i.id)).toEqual(["b", "a"]);
    // The salary came first that day: it is listed last.
    expect(groups[1]?.items.map((i) => i.id)).toEqual(["c", "d", "p"]);
  });

  it("is empty for no items", () => {
    expect(groupByDay([])).toEqual([]);
  });
});
