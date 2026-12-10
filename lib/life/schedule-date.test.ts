import { describe, expect, it } from "vitest";

import type { IsoDate } from "@/lib/dates/iso-date";

import { isScheduleDate, scheduleDefault } from "./schedule-date";

const today = "2026-12-10" as IsoDate;

describe("isScheduleDate", () => {
  it("takes only a day after today", () => {
    expect(isScheduleDate("2026-12-11", today)).toBe(true);
    expect(isScheduleDate("2026-12-10", today)).toBe(false);
    expect(isScheduleDate("2026-12-01", today)).toBe(false);
    expect(isScheduleDate("", today)).toBe(false);
    expect(isScheduleDate(null, today)).toBe(false);
  });
});

describe("scheduleDefault", () => {
  it("keeps a later day and otherwise offers tomorrow", () => {
    expect(scheduleDefault("2027-01-05", today)).toBe("2027-01-05");
    expect(scheduleDefault("2026-12-10", today)).toBe("2026-12-11");
    expect(scheduleDefault(null, today)).toBe("2026-12-11");
  });
});
