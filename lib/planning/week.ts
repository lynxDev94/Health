import "server-only";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import type { PlannedDay, WeeklyTargets } from "@/lib/rules/planning/types";
import {
  type WeeklyProgress,
  weeklyProgress,
} from "@/lib/rules/planning/weekly-progress";
import type { createClient } from "@/lib/supabase/server";

import { ensurePlan, ensureProgram } from "./ensure";
import {
  type FinishedSession,
  type PlannedRow,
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
  const programId = await ensureProgram(supabase);
  const [targets] = await Promise.all([
    getTargets(supabase, programId),
    ensurePlan(supabase, date, today, programId),
  ]);
  const [planned, finished] = await Promise.all([
    getPlannedRange(supabase, weekStart, weekEnd),
    getFinishedRange(supabase, weekStart, weekEnd),
  ]);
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
