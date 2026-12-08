import type { IsoDate } from "@/lib/dates/iso-date";
import { daysBetween, startOfIsoWeek } from "@/lib/dates/iso-date-math";

export type WeighIn = { date: IsoDate; weightKg: number };
export type WeeklyPoint = WeighIn & { weekStart: IsoDate };

const round2 = (value: number) => Math.round(value * 100) / 100;

/** One point per ISO week: the latest weigh-in of that week, oldest first. */
export function weeklySeries(weighIns: readonly WeighIn[]): WeeklyPoint[] {
  const byWeek = new Map<IsoDate, WeighIn>();
  for (const entry of weighIns) {
    const week = startOfIsoWeek(entry.date);
    const current = byWeek.get(week);
    if (!current || entry.date > current.date) byWeek.set(week, entry);
  }
  return [...byWeek.entries()]
    .map(([weekStart, entry]) => ({ ...entry, weekStart }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

export type TrendSummary = {
  latest: WeeklyPoint;
  start: WeeklyPoint;
  /** change from the week before (null when that week has no weigh-in) */
  weekChangeKg: number | null;
  sinceStartKg: number;
};

export function trendSummary(
  series: readonly WeeklyPoint[],
): TrendSummary | null {
  const latest = series.at(-1);
  const start = series[0];
  if (!latest || !start) return null;
  const previous = series.at(-2);
  const isPreviousWeek =
    previous !== undefined &&
    daysBetween(previous.weekStart, latest.weekStart) === 7;
  return {
    latest,
    start,
    weekChangeKg: isPreviousWeek
      ? round2(latest.weightKg - previous.weightKg)
      : null,
    sinceStartKg: round2(latest.weightKg - start.weightKg),
  };
}

/**
 * Average change per week between the latest point and the one `weeksBack` points
 * earlier, using the real time between them (gaps count). Null without enough points.
 */
export function averageWeeklyChange(
  series: readonly WeeklyPoint[],
  weeksBack: number,
): number | null {
  const latest = series.at(-1);
  const earlier = series.at(-1 - weeksBack);
  if (!latest || !earlier || weeksBack < 1) return null;
  const weeks = daysBetween(earlier.date, latest.date) / 7;
  if (weeks <= 0) return null;
  return round2((latest.weightKg - earlier.weightKg) / weeks);
}
