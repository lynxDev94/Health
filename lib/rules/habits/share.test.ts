import { describe, expect, it } from "vitest";

import { indexLogs } from "./log-index";
import { habitDoneShare } from "./share";
import { doneLog, makeHabit } from "./test-helpers";

describe("habitDoneShare", () => {
  it("is the share of due habit-days done", () => {
    const habits = [makeHabit({ id: "a" }), makeHabit({ id: "b" })];
    const logs = indexLogs([
      doneLog("2026-12-01", "a"),
      doneLog("2026-12-02", "a"),
      doneLog("2026-12-02", "b"),
    ]);
    expect(habitDoneShare(habits, logs, "2026-12-01", "2026-12-02")).toBe(75);
  });

  it("is null when nothing was due", () => {
    const habits = [makeHabit({ startDate: "2027-01-01" })];
    expect(
      habitDoneShare(habits, indexLogs([]), "2026-12-01", "2026-12-31"),
    ).toBeNull();
  });
});
