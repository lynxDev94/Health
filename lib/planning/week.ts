import "server-only";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import type { PlannedDay, WeeklyTargets } from "@/lib/rules/planning/types";
import {
  type WeeklyProgress,
  weeklyProgress,
} from "@/lib/rules/planning/weekly-progress";
import type { createClient } from "@/lib/supabase/server";

import { plannedRowsForWeek } from "@/lib/rules/planning/plan-from-template";

import { ensurePlan, ensureProgram } from "./ensure";
import {
  type FinishedSession,
  type PlannedRow,
  getActiveProgramWithTargets,
  getFinishedRange,
  getPlannedRange,
  getTargets,
} from "./queries";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type Week = {
  weekStart: IsoDate;
  weekEnd: IsoDate;
  programId: string;
  targets: WeeklyTargets;
  planned: PlannedRow[];
  finished: FinishedSession[];
  progress: WeeklyProgress;
};

export function toPlannedDay(row: PlannedRow): PlannedDay {
  return {
    id: row.id,
    date: row.date,
    type: row.type,
    minutes: row.minutes,
    families: row.families,
    status: row.status,
  };
}

/** The week containing `date`: planned (and generated if missing), done, progress. */
export async function loadWeek(
  supabase: Supabase,
  date: IsoDate,
  today: IsoDate,
): Promise<Week> {
  const weekStart = startOfIsoWeek(date);
  const weekEnd = addDays(weekStart, 6);
  // One parallel wave in the usual case; planning missing days is the rare extra step.
  const [active, plannedFirst, finished] = await Promise.all([
    getActiveProgramWithTargets(supabase),
    getPlannedRange(supabase, weekStart, weekEnd),
    getFinishedRange(supabase, weekStart, weekEnd),
  ]);
  const programId = active?.id ?? (await ensureProgram(supabase));
  const targets = active?.targets ?? (await getTargets(supabase, programId));
  const missing = plannedRowsForWeek({
    template: [],
    weekStart,
    existingDates: new Set(plannedFirst.map((row) => row.date)),
    today,
  });
  let planned = plannedFirst;
  if (missing.length > 0) {
    await ensurePlan(supabase, date, today, programId);
    // The same query as above: without `fresh` it would answer from before the insert.
    planned = await getPlannedRange(supabase, weekStart, weekEnd, {
      fresh: true,
    });
  }
  const progress = weeklyProgress({
    targets,
    done: finished,
    planned: planned.map(toPlannedDay),
    today,
  });
  return {
    weekStart,
    weekEnd,
    programId,
    targets,
    planned,
    finished,
    progress,
  };
}
