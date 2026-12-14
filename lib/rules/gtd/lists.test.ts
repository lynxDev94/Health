import { describe, expect, it } from "vitest";

import {
  followUpState,
  groupBy,
  groupByProject,
  listCounts,
  projectStats,
  scheduledGroup,
} from "./lists";

// Thursday
const TODAY = "2026-12-10";

describe("listCounts", () => {
  it("counts a scheduled task as Next from its day", () => {
    expect(
      listCounts(
        [
          { list: "inbox", showFrom: null },
          { list: "next", showFrom: null },
          { list: "scheduled", showFrom: TODAY },
          { list: "scheduled", showFrom: "2026-12-20" },
          { list: "someday", showFrom: null },
        ],
        TODAY,
      ),
    ).toEqual({ inbox: 1, next: 2, waiting: 0, scheduled: 1, someday: 1 });
  });

  it("leaves a paused project's Next tasks out, keeping its other lists", () => {
    expect(
      listCounts(
        [
          { list: "next", showFrom: null, projectStatus: "active" },
          { list: "next", showFrom: null, projectStatus: "someday" },
          { list: "scheduled", showFrom: TODAY, projectStatus: "done" },
          { list: "waiting", showFrom: null, projectStatus: "someday" },
          { list: "next", showFrom: null, projectStatus: null },
        ],
        TODAY,
      ),
    ).toEqual({ inbox: 0, next: 2, waiting: 1, scheduled: 0, someday: 0 });
  });
});

describe("followUpState", () => {
  it("is due on and after the follow-up day", () => {
    expect(followUpState(TODAY, TODAY)).toBe("due");
    expect(followUpState("2026-12-01", TODAY)).toBe("due");
    expect(followUpState("2026-12-11", TODAY)).toBe("later");
    expect(followUpState(null, TODAY)).toBe("none");
  });
});

describe("scheduledGroup", () => {
  it("splits this week, next week and later months", () => {
    expect(scheduledGroup("2026-12-13", TODAY)).toEqual({ kind: "this_week" });
    expect(scheduledGroup("2026-12-14", TODAY)).toEqual({ kind: "next_week" });
    expect(scheduledGroup("2026-12-20", TODAY)).toEqual({ kind: "next_week" });
    expect(scheduledGroup("2026-12-21", TODAY)).toEqual({
      kind: "month",
      month: "2026-12",
    });
    expect(scheduledGroup("2027-01-12", TODAY)).toEqual({
      kind: "month",
      month: "2027-01",
    });
  });

  it("keeps next week's days together across a month end", () => {
    expect(scheduledGroup("2027-01-01", "2026-12-24")).toEqual({
      kind: "next_week",
    });
  });
});

describe("groupBy", () => {
  it("keeps first-seen order, repeats multi-key items, puts the rest last", () => {
    const items = [
      { id: 1, keys: ["b"] },
      { id: 2, keys: [] },
      { id: 3, keys: ["a", "b"] },
    ];
    expect(
      groupBy(items, (item) => item.keys, "none").map((group) => [
        group.key,
        group.items.map((item) => item.id),
      ]),
    ).toEqual([
      ["b", [1, 3]],
      ["a", [3]],
      ["none", [2]],
    ]);
  });
});

describe("projectStats", () => {
  const open = (list: "next" | "waiting" | "someday" | "scheduled") => ({
    list,
    showFrom: list === "scheduled" ? "2026-12-20" : null,
  });

  it("counts next actions and done tasks", () => {
    expect(
      projectStats([open("next"), open("waiting")], 1, "active", TODAY),
    ).toEqual({
      next: 1,
      open: 2,
      paused: false,
      done: 1,
      total: 3,
      noNextAction: false,
    });
  });

  it("counts a scheduled task as next from its day", () => {
    expect(
      projectStats([{ list: "scheduled", showFrom: TODAY }], 0, "active", TODAY)
        .next,
    ).toBe(1);
  });

  it("flags an active project with nothing to do next", () => {
    expect(
      projectStats([open("waiting"), open("scheduled")], 0, "active", TODAY)
        .noNextAction,
    ).toBe(true);
    expect(projectStats([], 3, "someday", TODAY).noNextAction).toBe(false);
  });

  it("pauses a Someday project: no next actions, its open tasks counted", () => {
    expect(
      projectStats([open("next"), open("next")], 1, "someday", TODAY),
    ).toEqual({
      next: 0,
      open: 2,
      paused: true,
      done: 1,
      total: 3,
      noNextAction: false,
    });
  });

  it("gives a Done project no next actions and no warning", () => {
    const stats = projectStats([open("next")], 4, "done", TODAY);
    expect(stats.next).toBe(0);
    expect(stats.paused).toBe(false);
    expect(stats.noNextAction).toBe(false);
  });
});

describe("groupByProject", () => {
  const t = (id: string, projectId: string | null) => ({ id, projectId });

  it("puts No project first, then projects in the Projects order", () => {
    const tasks = [t("1", "b"), t("2", "a"), t("3", null), t("4", "b")];
    const projects = [{ id: "a" }, { id: "b" }];
    expect(
      groupByProject(tasks, projects).map((group) => [
        group.projectId,
        group.items.map((task) => task.id),
      ]),
    ).toEqual([
      [null, ["3"]],
      ["a", ["2"]],
      ["b", ["1", "4"]],
    ]);
  });

  it("follows the given order, not first appearance", () => {
    const tasks = [t("1", "a"), t("2", "c"), t("3", "b")];
    const projects = [{ id: "c" }, { id: "b" }, { id: "a" }];
    expect(
      groupByProject(tasks, projects).map((group) => group.projectId),
    ).toEqual(["c", "b", "a"]);
  });

  it("puts unknown projects last, in order of first appearance", () => {
    const tasks = [t("1", "x"), t("2", "a"), t("3", "y")];
    expect(
      groupByProject(tasks, [{ id: "a" }]).map((group) => group.projectId),
    ).toEqual(["a", "x", "y"]);
  });

  it("has no No project group without standalone tasks", () => {
    expect(groupByProject([t("1", "a")], [{ id: "a" }])).toHaveLength(1);
  });
});
