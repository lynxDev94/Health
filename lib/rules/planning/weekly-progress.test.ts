import { describe, expect, it } from "vitest";

import { TARGETS, done, plan } from "./test-helpers";
import { weeklyProgress } from "./weekly-progress";

// Week of Monday 2026-12-07; today is Wednesday 2026-12-09.
const TODAY = "2026-12-09";

describe("weeklyProgress", () => {
  it("counts done sessions by category, load and family", () => {
    const result = weeklyProgress({
      targets: TARGETS,
      done: [
        done("2026-12-07", "gym", 385, ["push"]),
        done("2026-12-08", "boxing", 245),
      ],
      planned: [],
      today: TODAY,
    });
    expect(result.sessions.strength).toEqual({
      done: 1,
      projected: 1,
      target: 3,
    });
    expect(result.sessions.conditioning.done).toBe(1);
    expect(result.load).toEqual({ done: 630, projected: 630, target: 650 });
    expect(result.families.push.done).toBe(1);
    expect(result.families.pull.done).toBe(0);
  });

  it("projects the rest of the plan at RPE 7", () => {
    const result = weeklyProgress({
      targets: TARGETS,
      done: [done("2026-12-07", "gym", 385, ["push"])],
      planned: [
        plan("2026-12-07", "gym", 55, ["push"]),
        plan("2026-12-09", "gym", 60, ["pull", "squat"]),
        plan("2026-12-10", "mobility", 20),
        plan("2026-12-11", null, null),
      ],
      today: TODAY,
    });
    expect(result.load.projected).toBe(385 + 60 * 7 + 20 * 7);
    expect(result.sessions.strength.projected).toBe(2);
    expect(result.sessions.mobility.projected).toBe(1);
    expect(result.families.pull.projected).toBe(1);
    expect(result.families.push.projected).toBe(1);
  });

  it("ignores skipped, moved, past and already-done planned days", () => {
    const result = weeklyProgress({
      targets: TARGETS,
      done: [done("2026-12-09", "boxing", 200)],
      planned: [
        plan("2026-12-08", "gym", 55, ["push"]),
        plan("2026-12-09", "gym", 55, ["push"]),
        plan("2026-12-10", "gym", 55, ["push"], { status: "skipped" }),
        plan("2026-12-11", "gym", 55, ["push"], { status: "moved" }),
      ],
      today: TODAY,
    });
    expect(result.load.projected).toBe(200);
    expect(result.families.push.projected).toBe(0);
  });

  it("gives n of m sessions: active plan days plus unplanned extras", () => {
    const result = weeklyProgress({
      targets: TARGETS,
      done: [
        done("2026-12-07", "gym", 385, ["push"]),
        done("2026-12-08", "mobility", 60),
      ],
      planned: [
        plan("2026-12-07", "gym", 55),
        plan("2026-12-08", null, null),
        plan("2026-12-09", "boxing", 35),
        plan("2026-12-10", "gym", 55, [], { status: "skipped" }),
      ],
      today: TODAY,
    });
    expect(result.done).toBe(2);
    expect(result.total).toBe(3);
  });

  it("never reports more done than total", () => {
    const result = weeklyProgress({
      targets: TARGETS,
      done: [
        done("2026-12-07", "gym", 300, [], "a"),
        done("2026-12-07", "mobility", 60, [], "b"),
      ],
      planned: [plan("2026-12-07", "gym", 55)],
      today: TODAY,
    });
    expect(result.total).toBeGreaterThanOrEqual(result.done);
  });
});
