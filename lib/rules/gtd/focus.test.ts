import { describe, expect, it } from "vitest";

import { countsAsNext, effectiveList, inPausedProject } from "./effective-list";
import {
  type FocusTask,
  focusPreview,
  focusReason,
  focusView,
  top3Candidates,
} from "./focus";

const TODAY = "2026-12-10";

function task(id: string, fields: Partial<FocusTask> = {}): FocusTask {
  return {
    id,
    list: "next",
    starred: false,
    top3Rank: null,
    top3Date: null,
    dueDate: null,
    showFrom: null,
    createdAt: `2026-12-01T00:00:0${id.length}Z`,
    ...fields,
  };
}

describe("effectiveList", () => {
  it("keeps every list but Scheduled as it is", () => {
    expect(effectiveList({ list: "inbox", showFrom: null }, TODAY)).toBe(
      "inbox",
    );
    expect(effectiveList({ list: "someday", showFrom: null }, TODAY)).toBe(
      "someday",
    );
  });

  it("hides a scheduled task until its day, then counts it as Next", () => {
    const tomorrow = { list: "scheduled" as const, showFrom: "2026-12-11" };
    expect(effectiveList(tomorrow, TODAY)).toBe("scheduled");
    expect(effectiveList(tomorrow, "2026-12-11")).toBe("next");
    expect(effectiveList(tomorrow, "2027-01-05")).toBe("next");
  });
});

describe("focusReason", () => {
  it("puts overdue before due today, both without a star", () => {
    expect(focusReason(task("a", { dueDate: "2026-12-08" }), TODAY)).toBe(
      "overdue",
    );
    expect(focusReason(task("a", { dueDate: TODAY }), TODAY)).toBe("due_today");
  });

  it("brings a scheduled task in on its show-from day only", () => {
    const scheduled = task("a", { list: "scheduled", showFrom: TODAY });
    expect(focusReason(scheduled, TODAY)).toBe("from_today");
    expect(focusReason(scheduled, "2026-12-11")).toBeNull();
    expect(
      focusReason(
        task("a", { list: "scheduled", showFrom: "2026-12-11" }),
        TODAY,
      ),
    ).toBeNull();
  });

  it("leaves out Someday and tasks hidden in Scheduled, even when due", () => {
    expect(
      focusReason(
        task("a", { list: "someday", starred: true, dueDate: TODAY }),
        TODAY,
      ),
    ).toBeNull();
    expect(
      focusReason(
        task("a", {
          list: "scheduled",
          showFrom: "2026-12-20",
          dueDate: TODAY,
        }),
        TODAY,
      ),
    ).toBeNull();
  });

  it("shows starred tasks and nothing else", () => {
    expect(focusReason(task("a", { starred: true }), TODAY)).toBe("starred");
    expect(focusReason(task("a"), TODAY)).toBeNull();
    expect(focusReason(task("a", { dueDate: "2026-12-11" }), TODAY)).toBeNull();
  });

  it("lets a due date win over the star", () => {
    expect(
      focusReason(task("a", { starred: true, dueDate: "2026-12-01" }), TODAY),
    ).toBe("overdue");
  });

  it("counts starred inbox items and due waiting tasks", () => {
    expect(
      focusReason(task("a", { list: "inbox", starred: true }), TODAY),
    ).toBe("starred");
    expect(
      focusReason(task("a", { list: "waiting", dueDate: TODAY }), TODAY),
    ).toBe("due_today");
  });

  it("treats a task scheduled for an earlier day as plain Next", () => {
    const earlier = task("a", { list: "scheduled", showFrom: "2026-12-05" });
    expect(focusReason(earlier, TODAY)).toBeNull();
    expect(focusReason({ ...earlier, starred: true }, TODAY)).toBe("starred");
  });
});

describe("focusView", () => {
  it("orders today's top 3 by rank and ignores older picks", () => {
    const view = focusView(
      [
        task("c", { top3Rank: 3, top3Date: TODAY }),
        task("a", { top3Rank: 1, top3Date: TODAY }),
        task("old", { top3Rank: 2, top3Date: "2026-12-09", starred: true }),
      ],
      TODAY,
    );
    expect(view.top3.map((t) => t.id)).toEqual(["a", "c"]);
    expect(view.also).toEqual([
      { task: expect.objectContaining({ id: "old" }), reason: "starred" },
    ]);
  });

  it("drops a top 3 pick that moved to Someday or a later Scheduled day", () => {
    const view = focusView(
      [
        task("someday", { list: "someday", top3Rank: 1, top3Date: TODAY }),
        task("later", {
          list: "scheduled",
          showFrom: "2026-12-12",
          top3Rank: 2,
          top3Date: TODAY,
        }),
      ],
      TODAY,
    );
    expect(view.top3).toEqual([]);
    expect(view.also).toEqual([]);
  });

  it("lists the rest by reason, oldest due date first", () => {
    const view = focusView(
      [
        task("star", { starred: true }),
        task("today", { dueDate: TODAY }),
        task("late2", { dueDate: "2026-12-09" }),
        task("late1", { dueDate: "2026-12-01" }),
        task("plain"),
      ],
      TODAY,
    );
    expect(view.also.map(({ task: t }) => t.id)).toEqual([
      "late1",
      "late2",
      "today",
      "star",
    ]);
  });
});

describe("focusPreview", () => {
  it("shows the top 3 when picked, with the Focus total", () => {
    const view = focusView(
      [
        task("a", { top3Rank: 1, top3Date: TODAY }),
        task("b", { starred: true }),
      ],
      TODAY,
    );
    expect(focusPreview(view)).toEqual({
      tasks: [expect.objectContaining({ id: "a" })],
      total: 2,
    });
  });

  it("falls back to the first three of the rest", () => {
    const view = focusView(
      ["a", "bb", "ccc", "dddd"].map((id) => task(id, { starred: true })),
      TODAY,
    );
    const preview = focusPreview(view);
    expect(preview.tasks.map((t) => t.id)).toEqual(["a", "bb", "ccc"]);
    expect(preview.total).toBe(4);
  });
});

describe("top3Candidates", () => {
  it("offers today's picks, then Focus by urgency, then the rest of Next", () => {
    const tasks = [
      task("starred", { starred: true }),
      task("plain"),
      task("due", { dueDate: TODAY }),
      task("late", { dueDate: "2026-12-08" }),
      task("pick", { top3Rank: 1, top3Date: TODAY }),
      task("someday", { list: "someday", starred: true }),
      task("later", { list: "scheduled", showFrom: "2026-12-20" }),
      task("inbox", { list: "inbox" }),
    ];
    const { suggested, more } = top3Candidates(tasks, TODAY);
    expect(suggested.map((t) => t.id)).toEqual([
      "pick",
      "late",
      "due",
      "starred",
    ]);
    expect(more.map((t) => t.id)).toEqual(["plain"]);
  });

  it("counts a task scheduled for today as Next", () => {
    const today = task("today", { list: "scheduled", showFrom: TODAY });
    const { suggested } = top3Candidates([today], TODAY);
    expect(suggested.map((t) => t.id)).toEqual(["today"]);
  });
});

describe("tasks of a paused project", () => {
  const paused = (id: string, fields: Partial<FocusTask> = {}) =>
    task(id, { projectStatus: "someday", ...fields });

  it("aren't brought onto Focus by a due date", () => {
    expect(focusReason(paused("a", { dueDate: "2026-12-08" }), TODAY)).toBe(
      null,
    );
    expect(focusReason(paused("a", { dueDate: TODAY }), TODAY)).toBeNull();
    expect(
      focusReason(
        task("a", {
          projectStatus: "done",
          list: "scheduled",
          showFrom: TODAY,
        }),
        TODAY,
      ),
    ).toBeNull();
  });

  it("still show when starred, with their due reason", () => {
    expect(focusReason(paused("a", { starred: true }), TODAY)).toBe("starred");
    expect(
      focusReason(paused("a", { starred: true, dueDate: TODAY }), TODAY),
    ).toBe("due_today");
  });

  it("stay in today's top 3 once picked", () => {
    const picked = paused("a", { top3Rank: 1, top3Date: TODAY });
    expect(focusView([picked], TODAY).top3).toEqual([picked]);
  });

  it("aren't offered from all of Next", () => {
    const { suggested, more } = top3Candidates(
      [paused("a"), task("b"), task("c", { projectStatus: "active" })],
      TODAY,
    );
    expect(suggested).toEqual([]);
    expect(more.map((t) => t.id)).toEqual(["b", "c"]);
  });
});

describe("countsAsNext", () => {
  it("leaves out a Someday or Done project's tasks only", () => {
    const next = { list: "next" as const, showFrom: null };
    expect(countsAsNext(next, TODAY)).toBe(true);
    expect(countsAsNext({ ...next, projectStatus: "active" }, TODAY)).toBe(
      true,
    );
    expect(countsAsNext({ ...next, projectStatus: "someday" }, TODAY)).toBe(
      false,
    );
    expect(countsAsNext({ ...next, projectStatus: "done" }, TODAY)).toBe(false);
    expect(inPausedProject({ projectStatus: null })).toBe(false);
  });
});
