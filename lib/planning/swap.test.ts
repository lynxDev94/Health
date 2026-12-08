import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { TARGETS } from "@/lib/rules/planning/test-helpers";
import { weeklyProgress } from "@/lib/rules/planning/weekly-progress";

import type { PlannedRow } from "./queries";
import {
  SWAP_PROBLEMS,
  type SwapContext,
  type SwapRoutineWithCount,
  buildSwapRows,
  evaluateChoice,
  rowVerdict,
} from "./swap";

// Week of Monday 7 December 2026; today is Tuesday the 8th.
const TODAY = "2026-12-08";

function row(
  date: string,
  type: PlannedRow["type"],
  extra: Partial<PlannedRow> = {},
): PlannedRow {
  return {
    id: `plan-${date}`,
    date,
    programId: "p",
    type,
    title: null,
    routineId: null,
    routineName: null,
    routineExercises: [],
    minutes: type ? 45 : null,
    note: null,
    source: "template",
    status: "planned",
    missedHandledAt: null,
    swappedFrom: null,
    swapReason: null,
    lightenFamily: null,
    lightenPct: null,
    families: [],
    ...extra,
  };
}

const PUSH: SwapRoutineWithCount = {
  id: "r-push",
  name: "Push A",
  type: "gym",
  families: ["push"],
  exerciseCount: 5,
};
const LEGS: SwapRoutineWithCount = {
  id: "r-legs",
  name: "Legs A",
  type: "gym",
  families: ["squat", "hinge"],
  exerciseCount: 4,
};

function context(planned: PlannedRow[], date = TODAY): SwapContext {
  const day = planned.find((r) => r.date === date)!;
  return {
    today: TODAY,
    day,
    week: {
      weekStart: "2026-12-07",
      weekEnd: "2026-12-13",
      programId: "p",
      targets: TARGETS,
      planned,
      finished: [],
      progress: weeklyProgress({
        targets: TARGETS,
        done: [],
        planned: [],
        today: TODAY,
      }),
    },
  };
}

const WEEK = [
  row("2026-12-07", null),
  row("2026-12-08", "gym", { routineId: PUSH.id, routineName: PUSH.name }),
  row("2026-12-09", null),
  row("2026-12-10", "gym"),
  row("2026-12-11", null),
  row("2026-12-12", "boxing"),
  row("2026-12-13", null),
];

describe("evaluateChoice", () => {
  it("can't swap to a routine that no longer exists", () => {
    const result = evaluateChoice(context(WEEK), {
      choice: { kind: "routine", routineId: "gone" },
      routine: null,
      reason: null,
      minutes: 45,
    });
    expect(result).toEqual({ ok: false, problem: "no-routine" });
  });

  it("can't move a rest day", () => {
    const result = evaluateChoice(context(WEEK, "2026-12-09"), {
      choice: { kind: "move" },
      routine: null,
      reason: null,
      minutes: 45,
    });
    expect(result).toEqual({ ok: false, problem: "rest-day" });
  });

  it("moves to the next rest day, or says there is none", () => {
    const moved = evaluateChoice(context(WEEK), {
      choice: { kind: "move" },
      routine: null,
      reason: null,
      minutes: 45,
    });
    expect(moved.ok && moved.value.moveTo?.date).toBe("2026-12-09");

    const busyWeek = WEEK.map((r) =>
      r.date > TODAY ? { ...r, type: "boxing" as const } : r,
    );
    expect(
      evaluateChoice(context(busyWeek), {
        choice: { kind: "move" },
        routine: null,
        reason: null,
        minutes: 45,
      }),
    ).toEqual({ ok: false, problem: "no-free-day" });
  });

  it("counts the chosen length in the week's load", () => {
    const load = (minutes: number) => {
      const result = evaluateChoice(context(WEEK), {
        choice: { kind: "type", type: "boxing" },
        routine: null,
        reason: null,
        minutes,
      });
      if (!result.ok) throw new Error(result.problem);
      const [loadCheck] = result.value.result.checks;
      return loadCheck.projected;
    };
    expect(load(60) - load(20)).toBe(40 * 7);
  });
});

describe("rowVerdict", () => {
  it("turns a problem into its sentence", () => {
    expect(rowVerdict({ ok: false, problem: "no-free-day" })).toEqual({
      ok: false,
      problem: SWAP_PROBLEMS["no-free-day"],
    });
  });

  it("carries the verdict, summary and check lines", () => {
    const evaluated = evaluateChoice(context(WEEK), {
      choice: { kind: "routine", routineId: LEGS.id },
      routine: LEGS,
      reason: null,
      minutes: 45,
    });
    const verdict = rowVerdict(evaluated);
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    expect(verdict.lines.map((l) => l.label)).toEqual([
      "Training load",
      "Muscle groups",
      "Recovery",
    ]);
    expect(verdict.summary.length).toBeGreaterThan(0);
    expect(verdict.changeDay).toBeNull();
  });
});

describe("buildSwapRows", () => {
  it("leaves out the planned routine and offers move and rest on a training day", () => {
    const keys = buildSwapRows(context(WEEK), [PUSH, LEGS]).map((r) => r.key);
    expect(keys).not.toContain(`routine:${PUSH.id}`);
    expect(keys).toContain(`routine:${LEGS.id}`);
    expect(keys).toContain("move");
    expect(keys).toContain("rest");
  });

  it("offers neither move nor rest on a rest day", () => {
    const rows = buildSwapRows(context(WEEK, "2026-12-09"), [PUSH]);
    const keys = rows.map((r) => r.key);
    expect(keys).toContain(`routine:${PUSH.id}`);
    expect(keys).not.toContain("move");
    expect(keys).not.toContain("rest");
    expect(rows.every((r) => r.timed)).toBe(true);
  });
});
