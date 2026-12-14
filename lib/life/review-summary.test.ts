import { describe, expect, it } from "vitest";

import { weekdayDate } from "./format";
import { reviewStepSummary } from "./review-summary";

const NONE = {
  inbox: 0,
  focus: 0,
  followUpDue: 0,
  scheduledSoon: 0,
  activeProjects: 0,
  stuckProjects: 0,
  somedayProjects: 0,
  someday: 0,
};

const SOME = {
  inbox: 1,
  focus: 5,
  followUpDue: 1,
  scheduledSoon: 4,
  activeProjects: 6,
  stuckProjects: 1,
  somedayProjects: 0,
  someday: 14,
};

describe("reviewStepSummary", () => {
  it("says what is waiting in each step", () => {
    expect(reviewStepSummary("inbox", SOME)).toBe("1 item to sort");
    expect(reviewStepSummary("focus", SOME)).toBe(
      "5 on Focus · unstar what you won’t do",
    );
    expect(reviewStepSummary("waiting", SOME)).toBe("1 to follow up today");
    expect(reviewStepSummary("scheduled", SOME)).toBe(
      "4 coming in the next 2 weeks",
    );
    expect(reviewStepSummary("projects", SOME)).toBe(
      "6 active · 1 without a next action",
    );
    expect(reviewStepSummary("someday", SOME)).toBe(
      "14 items · anything to start?",
    );
    expect(reviewStepSummary("brain_dump", SOME)).toBe(
      "Anything new on your mind?",
    );
  });

  it("says so when a step has nothing", () => {
    expect(reviewStepSummary("inbox", NONE)).toBe("All sorted");
    expect(reviewStepSummary("waiting", NONE)).toBe(
      "Nothing to follow up today",
    );
    expect(reviewStepSummary("projects", NONE)).toBe("No active projects");
    expect(reviewStepSummary("someday", NONE)).toBe("Empty");
    expect(reviewStepSummary("projects", { ...NONE, activeProjects: 2 })).toBe(
      "2 active · each has a next action",
    );
  });

  it("adds the projects on Someday to the projects step", () => {
    expect(reviewStepSummary("projects", { ...SOME, somedayProjects: 2 })).toBe(
      "6 active · 1 without a next action · 2 on Someday",
    );
    expect(reviewStepSummary("projects", { ...NONE, somedayProjects: 1 })).toBe(
      "No active projects · 1 on Someday",
    );
  });
});

describe("weekdayDate", () => {
  it("formats a day with its weekday", () => {
    expect(weekdayDate("2026-12-13")).toBe("Sun 13 Dec");
  });
});
