import { describe, expect, it } from "vitest";

import { recoveryConflicts } from "./recovery";

describe("recoveryConflicts", () => {
  it("flags the same family on consecutive days", () => {
    const conflicts = recoveryConflicts([
      { id: "a", date: "2026-12-07", families: ["push", "pull"], done: true },
      { id: "b", date: "2026-12-08", families: ["push"], done: false },
    ]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ family: "push", withDone: true });
    expect(conflicts[0]!.a.id).toBe("a");
    expect(conflicts[0]!.b.id).toBe("b");
  });

  it("allows the same family two days apart", () => {
    expect(
      recoveryConflicts([
        { id: "a", date: "2026-12-07", families: ["hinge"], done: true },
        { id: "b", date: "2026-12-09", families: ["hinge"], done: false },
      ]),
    ).toEqual([]);
  });

  it("marks planned-only conflicts as fixable", () => {
    const [conflict] = recoveryConflicts([
      { id: "a", date: "2026-12-10", families: ["hinge"], done: false },
      { id: "b", date: "2026-12-11", families: ["hinge"], done: false },
    ]);
    expect(conflict?.withDone).toBe(false);
  });

  it("works across a year boundary", () => {
    expect(
      recoveryConflicts([
        { id: "a", date: "2026-12-31", families: ["squat"], done: false },
        { id: "b", date: "2027-01-01", families: ["squat"], done: false },
      ]),
    ).toHaveLength(1);
  });

  it("reports one conflict per shared family", () => {
    expect(
      recoveryConflicts([
        {
          id: "a",
          date: "2026-12-07",
          families: ["push", "pull"],
          done: false,
        },
        {
          id: "b",
          date: "2026-12-07",
          families: ["pull", "push"],
          done: false,
        },
      ]).map((c) => c.family),
    ).toEqual(["push", "pull"]);
  });
});
