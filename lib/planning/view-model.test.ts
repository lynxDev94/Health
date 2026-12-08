import { describe, expect, it } from "vitest";

import type { FinishedSession, PlannedRow } from "./queries";
import {
  monthCells,
  monthGridRange,
  monthSessionCounts,
  nextMonth,
  planLabel,
  previousMonth,
  weekRows,
} from "./view-model";

function row(date: string, extra: Partial<PlannedRow> = {}): PlannedRow {
  return {
    id: `p-${date}`,
    date,
    programId: null,
    type: "gym",
    title: null,
    routineId: null,
    routineName: null,
    routineExercises: [],
    minutes: 55,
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

function finished(
  date: string,
  extra: Partial<FinishedSession> = {},
): FinishedSession {
  return {
    id: `s-${date}`,
    date,
    type: "boxing",
    load: 168,
    families: [],
    durationSeconds: 24 * 60,
    rpe: 7,
    plannedSessionId: null,
    routineId: null,
    ...extra,
  };
}

describe("planLabel", () => {
  it("names routines with their type, other sessions with minutes, rest with its note", () => {
    expect(planLabel(row("2026-12-07", { routineName: "Push day" }))).toBe(
      "Push day · gym",
    );
    expect(
      planLabel(row("2026-12-07", { type: "kettlebell", minutes: 30 })),
    ).toBe("Kettlebell · 30 min");
    expect(
      planLabel(
        row("2026-12-07", {
          type: null,
          minutes: null,
          note: "mobility 10 min",
        }),
      ),
    ).toBe("Rest · mobility 10 min");
  });
});

describe("weekRows", () => {
  const today = "2026-12-09";

  it("shows done sessions, hides a fulfilled plan and offers swap and start", () => {
    const rows = weekRows({
      weekStart: "2026-12-07",
      planned: [row("2026-12-07"), row("2026-12-09"), row("2026-12-10")],
      finished: [finished("2026-12-07")],
      today,
    });
    expect(rows).toHaveLength(7);
    expect(rows[0]).toMatchObject({
      weekday: "MON",
      dayNumber: 7,
      plan: null,
      done: [{ label: "Shadowboxing", detail: "24 min · RPE 7" }],
      canSwap: false,
    });
    expect(rows[2]).toMatchObject({
      isToday: true,
      canSwap: true,
      canStart: true,
    });
    expect(rows[3]).toMatchObject({ canSwap: true, canStart: false });
  });

  it("labels skipped and moved days without treating them as open", () => {
    const rows = weekRows({
      weekStart: "2026-12-07",
      planned: [
        row("2026-12-07", { status: "skipped" }),
        row("2026-12-08", {
          status: "moved",
          swappedFrom: {
            type: null,
            title: null,
            routineName: null,
            movedTo: "2026-12-09",
            movedFrom: null,
          },
        }),
        row("2026-12-09", { source: "moved" }),
      ],
      finished: [],
      today,
    });
    expect(rows[0]?.plan).toMatchObject({ badge: "Skipped", inactive: true });
    expect(rows[1]?.plan).toMatchObject({ badge: "Moved to Wednesday" });
    expect(rows[2]?.plan).toMatchObject({
      badge: "Moved here",
      inactive: false,
    });
  });

  it("keeps a moved or replaced session visible on the day it left", () => {
    const before = {
      type: "gym" as const,
      title: null,
      routineName: "Pull A",
      movedTo: null,
      movedFrom: "2026-12-07",
    };
    const rows = weekRows({
      weekStart: "2026-12-07",
      planned: [
        row("2026-12-08", {
          source: "moved",
          routineName: "Push A",
          swappedFrom: { ...before, movedTo: "2026-12-12" },
        }),
        row("2026-12-09", {
          source: "moved",
          routineName: "Push A",
          swappedFrom: before,
        }),
        row("2026-12-12", {
          source: "moved",
          routineName: "Pull A",
          swappedFrom: { ...before, type: null, movedFrom: "2026-12-08" },
        }),
      ],
      finished: [],
      today,
    });
    expect(rows[1]?.plan).toMatchObject({
      badge: "Moved from Monday",
      previous: { name: "Pull A", fate: "Moved to Saturday" },
    });
    expect(rows[2]?.plan).toMatchObject({
      previous: { name: "Pull A", fate: "Replaced by Push A" },
    });
    expect(rows[5]?.plan).toMatchObject({
      badge: "Moved from Tuesday",
      previous: null,
    });
  });
});

describe("months", () => {
  it("steps across the year", () => {
    expect(nextMonth("2026-12")).toBe("2027-01");
    expect(previousMonth("2027-01")).toBe("2026-12");
  });

  it("covers whole Monday-to-Sunday weeks", () => {
    expect(monthGridRange("2026-12")).toEqual({
      from: "2026-11-30",
      to: "2027-01-03",
    });
  });

  it("marks done and planned days", () => {
    const cells = monthCells({
      month: "2026-12",
      planned: [row("2026-12-07"), row("2026-12-10", { type: "mobility" })],
      finished: [finished("2026-12-07")],
      today: "2026-12-09",
    });
    const byDate = new Map(cells.map((c) => [c.date, c]));
    expect(byDate.get("2026-11-30")?.inMonth).toBe(false);
    expect(byDate.get("2026-12-07")).toMatchObject({
      done: ["boxing"],
      planned: null,
    });
    expect(byDate.get("2026-12-10")?.planned).toBe("mobility");
    expect(byDate.get("2026-12-09")?.isToday).toBe(true);
  });

  it("counts sessions done of planned in the month", () => {
    expect(
      monthSessionCounts(
        "2026-12",
        [
          row("2026-12-07"),
          row("2026-12-08", { type: null }),
          row("2026-11-30"),
        ],
        [finished("2026-12-07"), finished("2026-12-08")],
      ),
    ).toEqual({ done: 2, planned: 2 });
  });
});
