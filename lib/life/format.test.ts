import { describe, expect, it } from "vitest";

import { dueLabel, focusDetail, taskMeta } from "./format";

// Thursday
const TODAY = "2026-12-10";

describe("dueLabel", () => {
  it("names today, tomorrow and the days of this week", () => {
    expect(dueLabel(TODAY, TODAY)).toBe("due today");
    expect(dueLabel("2026-12-11", TODAY)).toBe("due tomorrow");
    expect(dueLabel("2026-12-14", TODAY)).toBe("due Mon");
  });

  it("uses the date further out", () => {
    expect(dueLabel("2027-01-11", TODAY)).toBe("due 11 Jan");
  });

  it("says since when a task is overdue", () => {
    expect(dueLabel("2026-12-08", TODAY)).toBe("overdue since Tue");
    expect(dueLabel("2026-11-30", TODAY)).toBe("overdue since 30 Nov");
  });
});

describe("taskMeta", () => {
  it("shows the project and the due date before tags", () => {
    expect(
      taskMeta(
        { projectName: "Mokejimai", dueDate: TODAY, tags: ["computer"] },
        TODAY,
      ),
    ).toBe("Mokejimai · due today");
  });

  it("falls back to the first tag, and leaves out what's missing", () => {
    expect(
      taskMeta({ projectName: null, dueDate: null, tags: ["errands"] }, TODAY),
    ).toBe("@errands");
    expect(
      taskMeta({ projectName: null, dueDate: null, tags: [] }, TODAY),
    ).toBe("");
  });
});

describe("focusDetail", () => {
  const base = { projectName: "Car sale", dueDate: null, tags: ["home"] };

  it("says why a task is on Focus after its project", () => {
    expect(
      focusDetail({ ...base, dueDate: "2026-12-08" }, "overdue", TODAY),
    ).toBe("Car sale · overdue since Tue");
    expect(focusDetail({ ...base, dueDate: TODAY }, "due_today", TODAY)).toBe(
      "Car sale · due today",
    );
    expect(focusDetail(base, "from_today", TODAY)).toBe(
      "Car sale · scheduled for today",
    );
  });

  it("shows the usual line for starred tasks", () => {
    expect(focusDetail(base, "starred", TODAY)).toBe("Car sale · @home");
  });
});
