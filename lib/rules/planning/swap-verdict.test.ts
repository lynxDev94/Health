import { describe, expect, it } from "vitest";

import { type SwapInput, swapVerdict } from "./swap-verdict";
import { TARGETS, done, plan } from "./test-helpers";

// Week of Monday 2026-12-07; today is Wednesday 2026-12-09.
const TODAY = "2026-12-09";

/** A balanced week that hits every target. */
function week(): SwapInput["planned"] {
  return [
    plan("2026-12-07", "gym", 60, ["push", "hinge"]),
    plan("2026-12-08", "boxing", 30),
    plan("2026-12-09", "gym", 60, ["pull", "squat"]),
    plan("2026-12-10", "mobility", 20),
    plan("2026-12-11", "gym", 60, ["push", "hinge"]),
    plan("2026-12-12", "boxing", 30),
    plan("2026-12-13", "gym", 60, ["pull", "squat"]),
  ];
}

const doneSoFar = [
  done("2026-12-07", "gym", 420, ["push", "hinge"]),
  done("2026-12-08", "boxing", 210),
];

function input(overrides: Partial<SwapInput>): SwapInput {
  return {
    targets: TARGETS,
    done: doneSoFar,
    planned: week(),
    targetDate: TODAY,
    replacement: { kind: "rest" },
    reason: null,
    today: TODAY,
    ...overrides,
  };
}

describe("swapVerdict", () => {
  it("is ok for a like-for-like swap", () => {
    // Done 630 + the rest of the plan 1610 = 2240.
    const result = swapVerdict(
      input({
        targets: { ...TARGETS, load: 2240 },
        replacement: {
          kind: "session",
          type: "kettlebell",
          minutes: 60,
          families: ["pull", "squat"],
        },
      }),
    );
    expect(result.verdict).toBe("ok");
    expect(result.changes).toEqual([]);
    expect(result.checks.map((c) => c.status)).toEqual(["ok", "ok", "ok"]);
  });

  it("suggests lightening a future planned day it now conflicts with", () => {
    // Thursday becomes a hinge session, the day before Friday's planned hinge.
    const result = swapVerdict(
      input({
        targetDate: "2026-12-10",
        replacement: {
          kind: "session",
          type: "kettlebell",
          minutes: 20,
          families: ["hinge"],
        },
      }),
    );
    expect(result.verdict).toBe("ok_with_change");
    expect(result.changes).toEqual([
      {
        kind: "lighten",
        date: "2026-12-11",
        plannedSessionId: "plan-2026-12-11",
        family: "hinge",
        intensityPct: 70,
      },
    ]);
    expect(result.checks[2]).toMatchObject({ key: "recovery", status: "warn" });
  });

  it("is bad when it trains a family within 48 h of a done session", () => {
    const result = swapVerdict(
      input({
        done: [
          done("2026-12-07", "gym", 420, ["push", "hinge"]),
          done("2026-12-08", "gym", 420, ["push"]),
        ],
        replacement: {
          kind: "session",
          type: "gym",
          minutes: 60,
          families: ["push"],
        },
      }),
    );
    expect(result.verdict).toBe("bad");
    expect(result.changes).toEqual([]);
    expect(result.checks[2]).toMatchObject({
      status: "bad",
      issues: [{ date: "2026-12-08", family: "push", withDone: true }],
    });
  });

  it("is bad when one planned day would need two families lightened", () => {
    const result = swapVerdict(
      input({
        targetDate: "2026-12-12",
        replacement: {
          kind: "session",
          type: "gym",
          minutes: 60,
          families: ["pull", "squat"],
        },
      }),
    );
    expect(result.verdict).toBe("bad");
  });

  it("is bad when the swap drops the load under 70 %", () => {
    const result = swapVerdict(
      input({
        done: [],
        planned: [plan("2026-12-09", "gym", 60), plan("2026-12-10", "gym", 30)],
      }),
    );
    expect(result.checks[0]).toMatchObject({ status: "bad", target: 650 });
    expect(result.verdict).toBe("bad");
  });

  it("never calls rest for low energy bad: the load is only a warning", () => {
    const result = swapVerdict(
      input({
        done: [],
        planned: [plan("2026-12-09", "gym", 60), plan("2026-12-10", "gym", 30)],
        reason: "low_energy",
      }),
    );
    expect(result.checks[0].status).toBe("warn");
    expect(result.verdict).toBe("ok");
  });

  it("doesn't blame a swap that raises an already low load", () => {
    const result = swapVerdict(
      input({
        done: [],
        planned: [plan("2026-12-09", "mobility", 20)],
        replacement: {
          kind: "session",
          type: "boxing",
          minutes: 45,
          families: [],
        },
      }),
    );
    expect(result.checks[0].status).toBe("warn");
    expect(result.verdict).toBe("ok");
  });

  it("moves a session to a later day and checks it there", () => {
    const planned = week().map((day) =>
      day.date === "2026-12-10" ? { ...day, type: null, minutes: null } : day,
    );
    const result = swapVerdict(
      input({ planned, replacement: { kind: "move", toDate: "2026-12-10" } }),
    );
    // Pull + squat on Thursday sits right before nothing heavy on Friday (push/hinge):
    // no new conflicts, the load is unchanged.
    expect(result.checks[0].projected).toBe(
      swapVerdict(
        input({
          planned,
          replacement: {
            kind: "session",
            type: "gym",
            minutes: 60,
            families: ["pull", "squat"],
          },
        }),
      ).checks[0].projected,
    );
    expect(result.verdict).toBe("ok");
  });

  it("warns about families the week falls short on", () => {
    const result = swapVerdict(input({ replacement: { kind: "rest" } }));
    expect(result.checks[1]).toMatchObject({
      key: "patterns",
      status: "warn",
      short: ["pull", "squat"],
    });
  });

  it("checks conflicts across the year boundary", () => {
    const result = swapVerdict({
      targets: TARGETS,
      done: [done("2026-12-31", "gym", 400, ["squat"])],
      planned: [
        plan("2026-12-31", "gym", 60, ["squat"]),
        plan("2027-01-01", "mobility", 20),
      ],
      targetDate: "2027-01-01",
      replacement: {
        kind: "session",
        type: "gym",
        minutes: 60,
        families: ["squat"],
      },
      reason: null,
      today: "2027-01-01",
    });
    expect(result.checks[2].status).toBe("bad");
  });
});
