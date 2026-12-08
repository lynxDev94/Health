import type { IsoDate } from "@/lib/dates/iso-date";

import { categoryOf } from "./families";
import {
  type Category,
  type DoneSession,
  FAMILIES,
  type Family,
  type PlannedDay,
  type WeeklyTargets,
} from "./types";

/** A planned session has no RPE yet: its load is counted as minutes × 7. */
export const PLANNED_RPE = 7;

export type Count = { done: number; projected: number; target: number };

export type WeeklyProgress = {
  sessions: Record<Category, Count>;
  load: Count;
  families: Record<Family, Count>;
  /** "n of m sessions" for Today */
  done: number;
  total: number;
};

export type WeeklyProgressInput = {
  targets: WeeklyTargets;
  /** finished sessions of the week */
  done: readonly DoneSession[];
  /** planned days of the week */
  planned: readonly PlannedDay[];
  today: IsoDate;
};

export function plannedLoad(day: Pick<PlannedDay, "type" | "minutes">): number {
  if (day.type === null) return 0;
  return (day.minutes ?? 0) * PLANNED_RPE;
}

/** A planned training day that still counts: not rest, not skipped or moved away. */
export function isActivePlan(day: PlannedDay): boolean {
  return day.type !== null && day.status === "planned";
}

/**
 * Planned days still ahead: today or later, active, and with no finished session on
 * that date yet (a session done that day fulfils the plan, linked or not).
 */
export function remainingPlan(
  planned: readonly PlannedDay[],
  done: readonly DoneSession[],
  today: IsoDate,
): PlannedDay[] {
  const doneDates = new Set(done.map((session) => session.date));
  return planned.filter(
    (day) => isActivePlan(day) && day.date >= today && !doneDates.has(day.date),
  );
}

/**
 * The week so far against the targets: done counts, and projected counts (done plus the
 * rest of the plan). Skipped and moved days, rest days and past days count for nothing.
 */
export function weeklyProgress(input: WeeklyProgressInput): WeeklyProgress {
  const { targets, done, planned, today } = input;
  const remaining = remainingPlan(planned, done, today);

  const sessions = {
    strength: count(targets.strength),
    conditioning: count(targets.conditioning),
    mobility: count(targets.mobility),
  };
  const families = Object.fromEntries(
    FAMILIES.map((family) => [family, count(targets.families[family])]),
  ) as Record<Family, Count>;
  const load = count(targets.load);

  for (const session of done) {
    const category = sessions[categoryOf(session.type)];
    category.done += 1;
    category.projected += 1;
    load.done += session.load;
    load.projected += session.load;
    for (const family of session.families) {
      families[family].done += 1;
      families[family].projected += 1;
    }
  }
  for (const day of remaining) {
    if (day.type === null) continue;
    sessions[categoryOf(day.type)].projected += 1;
    load.projected += plannedLoad(day);
    for (const family of day.families) families[family].projected += 1;
  }

  return {
    sessions,
    load,
    families,
    done: done.length,
    total: Math.max(done.length, sessionTotal(planned, done)),
  };
}

/** Active planned days, plus finished sessions on days with no active plan. */
function sessionTotal(
  planned: readonly PlannedDay[],
  done: readonly DoneSession[],
): number {
  const activeDates = new Set(
    planned.filter(isActivePlan).map((day) => day.date),
  );
  const extra = done.filter((session) => !activeDates.has(session.date));
  return activeDates.size + extra.length;
}

function count(target: number): Count {
  return { done: 0, projected: 0, target };
}
