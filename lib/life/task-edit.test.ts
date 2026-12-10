import { describe, expect, it } from "vitest";

import { normalizeTaskEdit, type TaskEdit, taskEditSchema } from "./task-edit";

const TODAY = "2026-12-10";

const base: TaskEdit = {
  title: "Book car service",
  notes: null,
  starred: false,
  list: "next",
  projectId: null,
  tagIds: [],
  dueDate: null,
  showFrom: null,
  waitingFor: null,
  followUpDate: null,
};

describe("normalizeTaskEdit", () => {
  it("schedules a task with a later show-from day", () => {
    expect(
      normalizeTaskEdit({ ...base, showFrom: "2026-12-14" }, TODAY),
    ).toMatchObject({ list: "scheduled", showFrom: "2026-12-14" });
    expect(
      normalizeTaskEdit(
        { ...base, list: "inbox", showFrom: "2026-12-14" },
        TODAY,
      ).list,
    ).toBe("scheduled");
  });

  it("keeps a Waiting task waiting, with who and when to follow up", () => {
    expect(
      normalizeTaskEdit(
        {
          ...base,
          list: "waiting",
          showFrom: "2026-12-14",
          waitingFor: "Bob",
          followUpDate: "2026-12-12",
        },
        TODAY,
      ),
    ).toMatchObject({
      list: "waiting",
      waitingFor: "Bob",
      followUpDate: "2026-12-12",
    });
  });

  it("drops the Waiting fields once a task leaves Waiting", () => {
    expect(
      normalizeTaskEdit(
        { ...base, waitingFor: "Bob", followUpDate: "2026-12-12" },
        TODAY,
      ),
    ).toMatchObject({ list: "next", waitingFor: null, followUpDate: null });
  });

  it("keeps Someday as it is, with its show-from day", () => {
    expect(
      normalizeTaskEdit(
        { ...base, list: "someday", showFrom: "2026-12-14" },
        TODAY,
      ),
    ).toMatchObject({ list: "someday", showFrom: "2026-12-14" });
  });

  it("turns Scheduled without a later day into Next and drops a past day", () => {
    expect(
      normalizeTaskEdit({ ...base, list: "scheduled" }, TODAY),
    ).toMatchObject({ list: "next", showFrom: null });
    expect(
      normalizeTaskEdit({ ...base, list: "scheduled", showFrom: TODAY }, TODAY),
    ).toMatchObject({ list: "next", showFrom: null });
  });
});

describe("taskEditSchema", () => {
  it("trims text and stores empty optional text as null", () => {
    const parsed = taskEditSchema.parse({
      ...base,
      title: "  Call  ",
      notes: "   ",
      waitingFor: " Mechanic ",
    });
    expect(parsed).toMatchObject({
      title: "Call",
      notes: null,
      waitingFor: "Mechanic",
    });
  });

  it("keeps the title on one line", () => {
    expect(
      taskEditSchema.parse({ ...base, title: "Call\n  the  bank\n" }).title,
    ).toBe("Call the bank");
  });

  it("refuses an empty title and a bad date", () => {
    expect(taskEditSchema.safeParse({ ...base, title: " " }).success).toBe(
      false,
    );
    expect(
      taskEditSchema.safeParse({ ...base, dueDate: "2026-13-01" }).success,
    ).toBe(false);
  });
});
