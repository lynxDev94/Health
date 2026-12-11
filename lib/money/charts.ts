import "server-only";

import { z } from "zod";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";
import { USUAL_PERIODS } from "@/lib/rules/money/budget";
import {
  breakdown,
  type Breakdown,
  type ChartRange,
  facts,
  type Facts,
  type Insight,
  type NoteSpend,
  spendTable,
  trend,
  TREND_PERIODS,
  type Trend,
  worthKnowing,
} from "@/lib/rules/money/insights";
import { createClient } from "@/lib/supabase/server";

import type { MoneyOverview } from "./overview";
import { getPeriodSpend } from "./queries";

export const CHART_RANGES: { value: ChartRange; label: string }[] = [
  { value: "this", label: "This period" },
  { value: "last", label: "Last period" },
  { value: "three", label: "3 periods" },
  { value: "year", label: "12 months" },
];

export type Charts = {
  breakdown: Breakdown;
  facts: Facts;
  /** the tapped category (or the largest) and its last six periods */
  trend: { categoryId: string; trend: Trend } | null;
  /** null before three finished periods ("Comes after 3 paydays") */
  insights: Insight[] | null;
};

const noteRowSchema = z.object({
  period_start: z.string(),
  note_key: z.string(),
  note: z.string(),
  category_id: z.string(),
  charges: z.number().int(),
  min_cents: z.number().int(),
  max_cents: z.number().int(),
});

async function getPeriodNotes(from: IsoDate): Promise<NoteSpend[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("money_period_notes", {
    p_from: from,
  });
  if (error) throw new Error("Could not load notes.");
  return z
    .array(noteRowSchema)
    .parse(data)
    .map((row) => ({
      periodStart: row.period_start,
      noteKey: row.note_key,
      note: row.note,
      categoryId: row.category_id,
      charges: row.charges,
      minCents: row.min_cents,
      maxCents: row.max_cents,
    }));
}

/**
 * Where it went (22c), from the overview's periods: totals per period and category
 * (all of each period, and only its first days for "This period so far"), and the
 * notes for repeating charges, all summed in the database.
 */
export async function getCharts(
  overview: MoneyOverview,
  range: ChartRange,
  selected: string | null,
  today: IsoDate,
): Promise<Charts | null> {
  const { periods, categories, current } = overview;
  if (!current) return null;
  const starts = periods.map((period) => period.startDate);
  const index = starts.lastIndexOf(current.period.startDate);
  // Whole periods, far enough back for 12 months, six trend periods and the three
  // periods before "3 periods".
  const back = Math.max(
    0,
    index - Math.max(TREND_PERIODS - 1, 2 * USUAL_PERIODS),
  );
  const yearAgo = addDays(today, -365);
  const firstInYear = starts.findIndex((start) => start >= yearAgo);
  const from =
    starts[firstInYear === -1 ? back : Math.min(back, firstInYear)] ??
    current.period.startDate;

  const [full, sameDays, notes] = await Promise.all([
    getPeriodSpend(from),
    getPeriodSpend(from, current.day),
    getPeriodNotes(starts[Math.max(0, index - USUAL_PERIODS)] ?? from),
  ]);
  const fullTable = spendTable(full);
  const sameDaysTable = spendTable(sameDays);
  const result = breakdown({
    range,
    starts,
    current: index,
    today,
    full: fullTable,
    sameDays: sameDaysTable,
    categories,
  });
  const chosen =
    categories.find((category) => category.id === selected)?.id ??
    result.bars.find((bar) => bar.amountCents > 0)?.categoryId ??
    null;

  return {
    breakdown: result,
    facts: facts(result),
    trend: chosen
      ? { categoryId: chosen, trend: trend(starts, index, fullTable, chosen) }
      : null,
    insights: worthKnowing({
      starts,
      current: index,
      full: fullTable,
      sameDays: sameDaysTable,
      categoryIds: categories.map((category) => category.id),
      notes,
    }),
  };
}
