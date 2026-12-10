import { describe, expect, it } from "vitest";

import {
  aimLabel,
  dayBlock,
  dayLabel,
  dueLabel,
  focusDetail,
  followUpLabel,
  monthLabel,
  taskMeta,
  waitingAge,
} from "./format";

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

describe("followUpLabel", () => {
  it.each([
    ["2026-12-08", "follow up since Tue"],
    ["2026-12-10", "follow up today"],
    ["2026-12-11", "follow up tomorrow"],
    ["2026-12-14", "follow up Mon 14"],
  ])("%s → %s", (date, label) => {
    expect(followUpLabel(date, TODAY)).toBe(label);
  });
});

describe("dayBlock and monthLabel", () => {
  it("splits a date into its day and weekday", () => {
    expect(dayBlock("2026-12-11")).toEqual({ day: "11", weekday: "Fri" });
  });

  it("adds the year only for another year", () => {
    expect(monthLabel("2026-12", TODAY)).toBe("December");
    expect(monthLabel("2027-01", TODAY)).toBe("January 2027");
  });
});

describe("aimLabel", () => {
  it("adds the year only for another year", () => {
    expect(aimLabel("2026-12-31", TODAY)).toBe("by 31 Dec");
    expect(aimLabel("2027-03-01", TODAY)).toBe("by 1 Mar 2027");
  });
});

describe("dayLabel", () => {
  it("names recent days", () => {
    expect(dayLabel(TODAY, TODAY)).toBe("today");
    expect(dayLabel("2026-12-09", TODAY)).toBe("yesterday");
    expect(dayLabel("2026-12-08", TODAY)).toBe("Tue");
    expect(dayLabel("2026-11-28", TODAY)).toBe("28 Nov");
  });
});

describe("waitingAge", () => {
  it("counts whole days", () => {
    expect(waitingAge(TODAY, TODAY)).toBe("today");
    expect(waitingAge("2026-12-09", TODAY)).toBe("1 day");
    expect(waitingAge("2026-12-05", TODAY)).toBe("5 days");
  });
});
