import { describe, expect, it } from "vitest";

import { planToLink } from "./plan-to-link";

describe("planToLink", () => {
  it("links to the day's plan of the same type", () => {
    expect(
      planToLink({
        sessionType: "gym",
        dayPlans: [{ id: "p1", type: "gym", status: "planned" }],
        linkedPlanIds: new Set(),
      }),
    ).toBe("p1");
  });

  it("doesn't link to another type, a rest day or a moved or skipped plan", () => {
    expect(
      planToLink({
        sessionType: "gym",
        dayPlans: [
          { id: "p1", type: "boxing", status: "planned" },
          { id: "p2", type: null, status: "planned" },
          { id: "p3", type: "gym", status: "moved" },
          { id: "p4", type: "gym", status: "skipped" },
        ],
        linkedPlanIds: new Set(),
      }),
    ).toBeNull();
  });

  it("is null on a day with no plan", () => {
    expect(
      planToLink({
        sessionType: "gym",
        dayPlans: [],
        linkedPlanIds: new Set(),
      }),
    ).toBeNull();
  });

  it("takes the next free plan of the type when the first is done", () => {
    expect(
      planToLink({
        sessionType: "gym",
        dayPlans: [
          { id: "p1", type: "gym", status: "planned" },
          { id: "p2", type: "gym", status: "planned" },
        ],
        linkedPlanIds: new Set(["p1"]),
      }),
    ).toBe("p2");
  });

  it("doesn't take a plan another session already did", () => {
    expect(
      planToLink({
        sessionType: "gym",
        dayPlans: [{ id: "p1", type: "gym", status: "planned" }],
        linkedPlanIds: new Set(["p1"]),
      }),
    ).toBeNull();
  });
});
