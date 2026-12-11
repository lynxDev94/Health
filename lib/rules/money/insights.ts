import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";

import { USUAL_PERIODS } from "./budget";

/**
 * "Where it went" (22c): bars per category against the usual, the facts beside the
 * donut, a category's trend and "Worth knowing". Pure functions over per-period totals
 * (money_period_spend); the screen only formats what comes out.
 */

/** Spent per period start → category id → cents. */
export type SpendTable = ReadonlyMap<IsoDate, ReadonlyMap<string, number>>;

export function spendTable(
  rows: readonly {
    occurredOn: IsoDate;
    categoryId: string;
    amountCents: number;
  }[],
): Map<IsoDate, Map<string, number>> {
  const table = new Map<IsoDate, Map<string, number>>();
  for (const row of rows) {
    const period = table.get(row.occurredOn) ?? new Map<string, number>();
    period.set(
      row.categoryId,
      (period.get(row.categoryId) ?? 0) + row.amountCents,
    );
    table.set(row.occurredOn, period);
  }
  return table;
}

function spentIn(
  table: SpendTable,
  start: IsoDate | undefined,
  categoryId: string,
) {
  return start === undefined ? 0 : (table.get(start)?.get(categoryId) ?? 0);
}

/** ▲ at 15 % or more above the usual, ▼ at 5 % or more below. */
const UP_PERCENT = 15;
const DOWN_PERCENT = 5;

export type ChartRange = "this" | "last" | "three" | "year";

export type Delta =
  | { kind: "up"; percent: number }
  | { kind: "down"; percent: number }
  | { kind: "same" }
  /** nothing usually, something now */
  | { kind: "new" };

export function deltaOf(amount: number, usual: number): Delta {
  if (usual === 0) return amount === 0 ? { kind: "same" } : { kind: "new" };
  const percent = Math.round(((amount - usual) / usual) * 100);
  if (percent >= UP_PERCENT) return { kind: "up", percent };
  if (percent <= -DOWN_PERCENT) return { kind: "down", percent: -percent };
  return { kind: "same" };
}

/**
 * Which periods a range covers (indexes, oldest first) and which ones it is compared
 * with: "This period" so far vs the same days of the three finished periods before it,
 * "Last period" vs the three before it, "3 periods" (the last three finished) vs the
 * three before those. "12 months" (periods started in the last 365 days) has no usual.
 */
export function rangePeriods(
  range: ChartRange,
  starts: readonly IsoDate[],
  current: number,
  today: IsoDate,
): { shown: number[]; baseline: number[] | null } {
  const span = (from: number, to: number) =>
    from < 0 || to < from
      ? []
      : Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const before = (first: number) =>
    first - USUAL_PERIODS >= 0 ? span(first - USUAL_PERIODS, first - 1) : null;
  if (current < 0) return { shown: [], baseline: null };
  switch (range) {
    case "this":
      return { shown: [current], baseline: before(current) };
    case "last":
      return current >= 1
        ? { shown: [current - 1], baseline: before(current - 1) }
        : { shown: [], baseline: null };
    case "three":
      return current >= USUAL_PERIODS
        ? {
            shown: span(current - USUAL_PERIODS, current - 1),
            baseline: before(current - USUAL_PERIODS),
          }
        : { shown: [], baseline: null };
    case "year": {
      const from = addDays(today, -365);
      return {
        shown: span(0, current).filter((i) => (starts[i] ?? "") >= from),
        baseline: null,
      };
    }
  }
}

export type CategoryBar = {
  categoryId: string;
  amountCents: number;
  /** the limit for the range (a period's limit × periods shown); null without one */
  limitCents: number | null;
  /** what is usual for the range; null when there is too little history */
  usualCents: number | null;
  delta: Delta | null;
};

export type Breakdown = {
  bars: CategoryBar[];
  totalCents: number;
  usualTotalCents: number | null;
};

/**
 * Spent per category in the range, largest first, with its limit and its usual: the
 * baseline periods' average, times the periods shown. For "This period" the baseline
 * comes from `sameDays` (only the first days of each period, as many as have passed).
 */
export function breakdown(input: {
  range: ChartRange;
  starts: readonly IsoDate[];
  current: number;
  today: IsoDate;
  full: SpendTable;
  sameDays: SpendTable;
  categories: readonly { id: string; limitCents: number | null }[];
}): Breakdown {
  const { shown, baseline } = rangePeriods(
    input.range,
    input.starts,
    input.current,
    input.today,
  );
  const baseTable = input.range === "this" ? input.sameDays : input.full;
  const bars = input.categories.map((category): CategoryBar => {
    const amountCents = shown.reduce(
      (sum, i) => sum + spentIn(input.full, input.starts[i], category.id),
      0,
    );
    const usualCents =
      baseline === null
        ? null
        : Math.round(
            (baseline.reduce(
              (sum, i) =>
                sum + spentIn(baseTable, input.starts[i], category.id),
              0,
            ) /
              baseline.length) *
              shown.length,
          );
    return {
      categoryId: category.id,
      amountCents,
      limitCents:
        category.limitCents === null || shown.length === 0
          ? null
          : category.limitCents * shown.length,
      usualCents,
      delta: usualCents === null ? null : deltaOf(amountCents, usualCents),
    };
  });
  bars.sort((a, b) => b.amountCents - a.amountCents);
  const totalCents = bars.reduce((sum, bar) => sum + bar.amountCents, 0);
  return {
    bars,
    totalCents,
    usualTotalCents:
      baseline === null
        ? null
        : bars.reduce((sum, bar) => sum + (bar.usualCents ?? 0), 0),
  };
}

export type Facts = {
  /** the largest category and its share of the total, in whole percent */
  top: { categoryId: string; percent: number } | null;
  /** categories over their limit, largest first */
  overLimit: string[];
  /** the total vs the usual total, in whole percent; null without a usual */
  vsUsualPercent: number | null;
};

export function facts(result: Breakdown): Facts {
  const first = result.bars[0];
  return {
    top:
      first && first.amountCents > 0 && result.totalCents > 0
        ? {
            categoryId: first.categoryId,
            percent: Math.round((first.amountCents / result.totalCents) * 100),
          }
        : null,
    overLimit: result.bars
      .filter(
        (bar) => bar.limitCents !== null && bar.amountCents > bar.limitCents,
      )
      .map((bar) => bar.categoryId),
    vsUsualPercent:
      result.usualTotalCents === null || result.usualTotalCents === 0
        ? null
        : Math.round(
            ((result.totalCents - result.usualTotalCents) /
              result.usualTotalCents) *
              100,
          ),
  };
}

/** Periods in the trend card. */
export const TREND_PERIODS = 6;
/** Changes smaller than this read as "about the same". */
const SAME_CENTS = 500;

export type Trend = {
  points: { start: IsoDate; amountCents: number; partial: boolean }[];
  /** the last finished period vs the first one shown; null with fewer than two finished */
  change: { cents: number; since: IsoDate } | null;
};

/** A category per period, the last six up to the current one (still running: partial). */
export function trend(
  starts: readonly IsoDate[],
  current: number,
  full: SpendTable,
  categoryId: string,
): Trend {
  const first = Math.max(0, current - TREND_PERIODS + 1);
  const points = [];
  for (let i = first; i <= current; i++) {
    const start = starts[i];
    if (start === undefined) continue;
    points.push({
      start,
      amountCents: spentIn(full, start, categoryId),
      partial: i === current,
    });
  }
  const finished = points.filter((point) => !point.partial);
  const from = finished[0];
  const to = finished.at(-1);
  return {
    points,
    change:
      from && to && finished.length >= 2
        ? { cents: to.amountCents - from.amountCents, since: from.start }
        : null,
  };
}

/** "up", "down" or "same" for a trend's change. */
export function changeDirection(cents: number): "up" | "down" | "same" {
  if (Math.abs(cents) < SAME_CENTS) return "same";
  return cents > 0 ? "up" : "down";
}

// ---------- Worth knowing ----------

/** A rise this big (and at least €10) makes "fastest-growing". */
const GROWTH_MIN_CENTS = 1000;
/** Below this usual amount (early in a period, a rare category) a rise is noise. */
const GROWTH_MIN_USUAL_CENTS = 2000;
/** Repeating charges: amounts within ±10 % of each other. */
const REPEAT_TOLERANCE = 0.1;
/** Consecutive periods with the same charge before it counts as repeating. */
const REPEAT_MIN_PERIODS = 2;
/** Most "Worth knowing" items shown. */
const MAX_INSIGHTS = 3;

export type NoteSpend = {
  periodStart: IsoDate;
  noteKey: string;
  note: string;
  categoryId: string;
  charges: number;
  minCents: number;
  maxCents: number;
};

export type Insight =
  | { kind: "fastest"; categoryId: string; percent: number }
  | { kind: "rising"; categoryId: string; cents: number }
  | {
      kind: "repeating";
      charges: { note: string; categoryId: string; amountCents: number }[];
      monthlyCents: number;
    };

/**
 * Up to three things worth knowing, computed here (no AI): the fastest-growing category
 * this period (vs the same days of the last three), a category that rose three finished
 * periods in a row, and repeating charges. Null with fewer than three finished periods.
 */
export function worthKnowing(input: {
  starts: readonly IsoDate[];
  current: number;
  full: SpendTable;
  sameDays: SpendTable;
  categoryIds: readonly string[];
  notes: readonly NoteSpend[];
}): Insight[] | null {
  const { starts, current } = input;
  if (current < USUAL_PERIODS) return null;
  const insights: Insight[] = [];

  const fastest = fastestGrowing(input);
  if (fastest) insights.push(fastest);
  const rising = risingThreeTimes(input);
  if (rising) insights.push(rising);
  const repeating = repeatingCharges(input.notes, starts, current);
  if (repeating) insights.push(repeating);
  return insights.slice(0, MAX_INSIGHTS);
}

function fastestGrowing(input: {
  starts: readonly IsoDate[];
  current: number;
  full: SpendTable;
  sameDays: SpendTable;
  categoryIds: readonly string[];
}): Insight | null {
  let best: { categoryId: string; percent: number } | null = null;
  for (const categoryId of input.categoryIds) {
    const now = spentIn(input.full, input.starts[input.current], categoryId);
    let base = 0;
    for (let i = input.current - USUAL_PERIODS; i < input.current; i++)
      base += spentIn(input.sameDays, input.starts[i], categoryId);
    const usual = base / USUAL_PERIODS;
    if (usual < GROWTH_MIN_USUAL_CENTS || now - usual < GROWTH_MIN_CENTS)
      continue;
    const percent = Math.round(((now - usual) / usual) * 100);
    if (percent < UP_PERCENT) continue;
    if (!best || percent > best.percent) best = { categoryId, percent };
  }
  return best ? { kind: "fastest", ...best } : null;
}

function risingThreeTimes(input: {
  starts: readonly IsoDate[];
  current: number;
  full: SpendTable;
  categoryIds: readonly string[];
}): Insight | null {
  let best: { categoryId: string; cents: number } | null = null;
  for (const categoryId of input.categoryIds) {
    // The last three finished periods, oldest first.
    const amounts = [3, 2, 1].map((back) =>
      spentIn(input.full, input.starts[input.current - back], categoryId),
    );
    const [a, b, c] = amounts as [number, number, number];
    if (!(a > 0 && a < b && b < c)) continue;
    if (!best || c - a > best.cents) best = { categoryId, cents: c - a };
  }
  return best ? { kind: "rising", ...best } : null;
}

/**
 * Charges with the same note that appear exactly once in each of two or more
 * consecutive periods, at amounts within ±10 % of each other, still going (the run
 * reaches the current period or the one before). Weekly shopping at the same place
 * appears more than once per period, so it doesn't count.
 */
export function repeatingCharges(
  notes: readonly NoteSpend[],
  starts: readonly IsoDate[],
  current: number,
): Extract<Insight, { kind: "repeating" }> | null {
  const index = new Map(starts.map((start, i) => [start, i]));
  const byNote = Map.groupBy(notes, (row) => row.noteKey);
  const charges: { note: string; categoryId: string; amountCents: number }[] =
    [];
  for (const rows of byNote.values()) {
    const byPeriod = new Map<number, NoteSpend>();
    for (const row of rows) {
      const i = index.get(row.periodStart);
      if (i !== undefined) byPeriod.set(i, row);
    }
    // Walk back from the current period (or the one before) while it repeats.
    const end = byPeriod.has(current) ? current : current - 1;
    const latest = byPeriod.get(end);
    if (!latest || latest.charges !== 1) continue;
    let low = latest.minCents;
    let high = latest.maxCents;
    let length = 0;
    for (let i = end; i >= 0; i--) {
      const row = byPeriod.get(i);
      if (!row || row.charges !== 1) break;
      const nextLow = Math.min(low, row.minCents);
      const nextHigh = Math.max(high, row.maxCents);
      if (nextHigh > nextLow * (1 + REPEAT_TOLERANCE)) break;
      low = nextLow;
      high = nextHigh;
      length++;
    }
    if (length < REPEAT_MIN_PERIODS) continue;
    charges.push({
      note: latest.note,
      categoryId: latest.categoryId,
      amountCents: latest.maxCents,
    });
  }
  if (charges.length === 0) return null;
  charges.sort((a, b) => b.amountCents - a.amountCents);
  return {
    kind: "repeating",
    charges,
    monthlyCents: charges.reduce((sum, charge) => sum + charge.amountCents, 0),
  };
}
