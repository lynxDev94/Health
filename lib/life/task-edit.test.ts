import { describe, expect, it } from "vitest";

import {
  normalizeTaskEdit,
  repeatColumns,
  type TaskEdit,
  taskEditSchema,
} from "./task-edit";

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
  repeat: null,
};

describe("repeat in taskEditSchema", () => {
  const parse = (repeat: unknown) =>
    taskEditSchema.safeParse({ ...base, repeat });

  it("accepts each kind within the database limits", () => {
    expect(parse({ kind: "daily" }).success).toBe(true);
    expect(parse({ kind: "monthly", monthDay: 31 }).success).toBe(true);
    expect(parse({ kind: "after_completion", everyDays: 365 }).success).toBe(
      true,
    );
  });

  it("sorts weekdays and drops repeats", () => {
    const result = parse({ kind: "weekly", weekdays: [4, 1, 4] });
    expect(result.success && result.data.repeat).toEqual({
      kind: "weekly",
      weekdays: [1, 4],
    });
  });

  it("refuses what the database would refuse", () => {
    expect(parse({ kind: "weekly", weekdays: [] }).success).toBe(false);
    expect(parse({ kind: "weekly", weekdays: [8] }).success).toBe(false);
    expect(parse({ kind: "monthly", monthDay: 32 }).success).toBe(false);
    expect(parse({ kind: "after_completion", everyDays: 0 }).success).toBe(
      false,
    );
    expect(
      parse({ kind: "after_completion", everyDays: Number.NaN }).success,
    ).toBe(false);
    expect(parse({ kind: "yearly" }).success).toBe(false);
  });
});

describe("repeatColumns", () => {
  it("fills only the kind's own column", () => {
    expect(repeatColumns({ kind: "monthly", monthDay: 5 })).toEqual({
      repeat_kind: "monthly",
      repeat_weekdays: null,
      repeat_month_day: 5,
      repeat_every_days: null,
    });
    expect(repeatColumns(null)).toEqual({
      repeat_kind: null,
      repeat_weekdays: null,
      repeat_month_day: null,
      repeat_every_days: null,
    });
  });
});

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
