import { describe, expect, it } from "vitest";

import { type ExerciseEntry, completedHistory, lastTime } from "./last-time";

const entry = (
  sessionId: string,
  date: string,
  startedAt: string,
  done = true,
): ExerciseEntry => ({
  sessionId,
  date,
  startedAt,
  targetReps: 8,
  sets: [{ weightKg: 60, reps: 8, done }],
});

describe("lastTime", () => {
  const entries = [
    entry("a", "2026-12-01", "2026-12-01T08:00:00Z"),
    entry("b", "2026-12-03", "2026-12-03T08:00:00Z"),
    entry("c", "2026-12-03", "2026-12-03T18:00:00Z"),
    entry("skipped", "2026-12-04", "2026-12-04T08:00:00Z", false),
    entry("now", "2026-12-05", "2026-12-05T08:00:00Z"),
  ];

  it("returns the latest earlier entry with a completed set", () => {
    expect(lastTime(entries, "now")?.sessionId).toBe("c");
  });

  it("skips the current session and entries without completed sets", () => {
    expect(
      lastTime([entry("now", "2026-12-05", "2026-12-05T08:00:00Z")], "now"),
    ).toBeNull();
    expect(
      lastTime([entry("x", "2026-12-05", "2026-12-05T08:00:00Z", false)], null),
    ).toBeNull();
  });

  it("orders history newest first", () => {
    expect(completedHistory(entries, "now").map((e) => e.sessionId)).toEqual([
      "c",
      "b",
      "a",
    ]);
  });
});
