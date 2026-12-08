import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";
import type { SessionType } from "@/lib/workouts/constants";

export type TemplateDay = {
  /** ISO weekday 1 (Mon) … 7 (Sun) */
  weekday: number;
  type: SessionType | null;
  title: string | null;
  routineId: string | null;
  /** follow-along days: the chosen video, if any */
  videoId: string | null;
  minutes: number | null;
  note: string | null;
};

export type NewPlannedRow = Omit<TemplateDay, "weekday"> & { date: IsoDate };

/**
 * The planned rows a week is missing, from the template. Days already planned and days
 * before today are left alone (the past is never back-filled). A weekday without a
 * template entry becomes a rest day.
 */
export function plannedRowsForWeek(input: {
  template: readonly TemplateDay[];
  /** Monday of the week */
  weekStart: IsoDate;
  existingDates: ReadonlySet<IsoDate>;
  today: IsoDate;
}): NewPlannedRow[] {
  const rows: NewPlannedRow[] = [];
  for (let weekday = 1; weekday <= 7; weekday++) {
    const date = addDays(input.weekStart, weekday - 1);
    if (date < input.today || input.existingDates.has(date)) continue;
    const day = input.template.find((d) => d.weekday === weekday);
    rows.push({
      date,
      type: day?.type ?? null,
      title: day?.type ? (day.title ?? null) : null,
      routineId: day?.type ? (day.routineId ?? null) : null,
      videoId: day?.type === "follow_along" ? (day.videoId ?? null) : null,
      minutes: day?.type ? (day.minutes ?? null) : null,
      note: day?.note ?? null,
    });
  }
  return rows;
}
