import { describe, expect, it } from "vitest";

import type { FocusTask } from "./focus";
import { reviewCounts, reviewWeekStart, showReviewCard } from "./review";
import { isReviewStep, nextReviewStep, REVIEW_STEPS } from "./review-steps";

// Thursday; the 13th is a Sunday and the 14th a Monday.
const THURSDAY = "2026-12-10";
const SUNDAY = "2026-12-13";
const MONDAY = "2026-12-14";

type Task = FocusTask & {
  projectId: string | null;
  followUpDate: string | null;
};

function task(id: string, fields: Partial<Task> = {}): Task {
  return {
    id,
    list: "next",
    starred: false,
    top3Rank: null,
    top3Date: null,
    dueDate: null,
    showFrom: null,
    createdAt: "2026-12-01T00:00:00Z",
    projectId: null,
    followUpDate: null,
    ...fields,
  };
}

describe("reviewWeekStart", () => {
  it("is this week's Monday from Tuesday to Sunday", () => {
    expect(reviewWeekStart("2026-12-08")).toBe("2026-12-07");
    expect(reviewWeekStart(THURSDAY)).toBe("2026-12-07");
    expect(reviewWeekStart(SUNDAY)).toBe("2026-12-07");
  });

  it("is the previous Monday on a Monday: the week that just ended", () => {
    expect(reviewWeekStart(MONDAY)).toBe("2026-12-07");
    expect(reviewWeekStart("2026-12-15")).toBe("2026-12-14");
  });

  it("crosses a year", () => {
    expect(reviewWeekStart("2027-01-03")).toBe("2026-12-28");
    expect(reviewWeekStart("2027-01-04")).toBe("2026-12-28");
  });
});

describe("showReviewCard", () => {
  it("shows on Sunday and Monday until the review is done", () => {
    expect(showReviewCard(SUNDAY, false)).toBe(true);
    expect(showReviewCard(MONDAY, false)).toBe(true);
    expect(showReviewCard(SUNDAY, true)).toBe(false);
    expect(showReviewCard(MONDAY, true)).toBe(false);
  });

  it("stays away on other days", () => {
    expect(showReviewCard(THURSDAY, false)).toBe(false);
    expect(showReviewCard("2026-12-12", false)).toBe(false);
    expect(showReviewCard("2026-12-15", false)).toBe(false);
  });
});

describe("review steps", () => {
  it("has 7 steps, inbox first and brain dump last", () => {
    expect(REVIEW_STEPS).toHaveLength(7);
    expect(REVIEW_STEPS[0]).toBe("inbox");
    expect(REVIEW_STEPS[6]).toBe("brain_dump");
  });

  it("knows its step names", () => {
    expect(isReviewStep("waiting")).toBe(true);
    expect(isReviewStep("next")).toBe(false);
    expect(isReviewStep(undefined)).toBe(false);
  });

  it("continues with the first step not done, in order", () => {
    expect(nextReviewStep([])).toBe("inbox");
    expect(nextReviewStep(["inbox", "focus"])).toBe("waiting");
    expect(nextReviewStep(["focus"])).toBe("inbox");
    expect(nextReviewStep([...REVIEW_STEPS])).toBeNull();
  });
});

describe("reviewCounts", () => {
  it("counts what each step looks at", () => {
    const tasks = [
      task("in1", { list: "inbox" }),
      task("in2", { list: "inbox" }),
      task("star", { starred: true }),
      task("due", { dueDate: THURSDAY }),
      task("someday-star", { list: "someday", starred: true }),
      task("w-due", { list: "waiting", followUpDate: "2026-12-09" }),
      task("w-later", { list: "waiting", followUpDate: "2026-12-11" }),
      task("w-none", { list: "waiting" }),
      task("s-soon", { list: "scheduled", showFrom: "2026-12-24" }),
      task("s-edge", { list: "scheduled", showFrom: "2026-12-24" }),
      task("s-far", { list: "scheduled", showFrom: "2026-12-25" }),
      task("s-today", { list: "scheduled", showFrom: THURSDAY }),
      task("p1-next", { projectId: "p1" }),
      task("p2-someday", { list: "someday", projectId: "p2" }),
    ];
    const projects = [
      { id: "p1", status: "active" },
      { id: "p2", status: "active" },
      { id: "p3", status: "active" },
      { id: "p4", status: "someday" },
    ];
    expect(reviewCounts(tasks, projects, THURSDAY)).toEqual({
      inbox: 2,
      // starred, due today, and the scheduled task shown from today
      focus: 3,
      followUpDue: 1,
      scheduledSoon: 2,
      activeProjects: 3,
      stuckProjects: 2,
      somedayProjects: 1,
      someday: 2,
    });
  });

  it("counts a scheduled task whose day has come as Next for its project", () => {
    const tasks = [
      task("p1", { list: "scheduled", showFrom: THURSDAY, projectId: "p1" }),
    ];
    const counts = reviewCounts(
      tasks,
      [{ id: "p1", status: "active" }],
      THURSDAY,
    );
    expect(counts.stuckProjects).toBe(0);
    expect(counts.scheduledSoon).toBe(0);
  });
});

describe("reviewCounts with paused projects", () => {
  it("never counts a Someday project as stuck, and counts it to decide on", () => {
    const counts = reviewCounts(
      [],
      [
        { id: "p1", status: "someday" },
        { id: "p2", status: "someday" },
        { id: "p3", status: "done" },
      ],
      "2026-12-10",
    );
    expect(counts.stuckProjects).toBe(0);
    expect(counts.activeProjects).toBe(0);
    expect(counts.somedayProjects).toBe(2);
  });
});
