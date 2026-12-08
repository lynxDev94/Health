import "server-only";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import {
  type Replacement,
  type SwapReason,
  type SwapResult,
  swapVerdict,
} from "@/lib/rules/planning/swap-verdict";
import type { createClient } from "@/lib/supabase/server";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";

import { MAX_WEEKS_AHEAD } from "./constants";
import { type PlannedRow, type Routine, getRoutine } from "./queries";
import type { SwapChoice } from "./schema";
import { type Week, loadWeek, toPlannedDay } from "./week";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** What the day becomes, ready to write. */
export type SwapTarget = {
  type: SessionType | null;
  title: string | null;
  routineId: string | null;
  minutes: number | null;
};

export type EvaluatedSwap = {
  week: Week;
  day: PlannedRow;
  target: SwapTarget;
  /** for a move: the day the session goes to */
  moveTo: PlannedRow | null;
  routine: Routine | null;
  result: SwapResult;
};

export type SwapProblem =
  | "past"
  | "no-plan"
  | "rest-day"
  | "already-trained"
  | "no-routine"
  | "no-free-day";

export const SWAP_PROBLEMS: Record<SwapProblem, string> = {
  past: "Only today and later days can be swapped.",
  "no-plan": "There's no plan for that day.",
  "rest-day": "A rest day has nothing to move.",
  "already-trained": "You've already trained that day.",
  "no-routine": "That routine no longer exists.",
  "no-free-day": "No rest day is left this week to move it to.",
};

/** The calendar plans MAX_WEEKS_AHEAD weeks ahead; nothing exists beyond this date. */
export function lastPlannedDate(today: IsoDate): IsoDate {
  return addDays(startOfIsoWeek(today), 7 * MAX_WEEKS_AHEAD + 6);
}

/** The next rest day after `date` in the same week, if any (and not before today). */
export function nextRestDay(
  planned: readonly PlannedRow[],
  date: IsoDate,
  today: IsoDate,
): PlannedRow | null {
  return (
    planned.find(
      (row) =>
        row.date > date &&
        row.date >= today &&
        row.type === null &&
        row.status === "planned",
    ) ?? null
  );
}

/**
 * Loads the week, applies the choice and runs the swap rules. Used by the verdict
 * screen and again, from scratch, by the action that saves the swap.
 */
export async function evaluateSwap(
  supabase: Supabase,
  input: {
    date: IsoDate;
    choice: SwapChoice;
    reason: SwapReason | null;
    minutes: number;
  },
  today: IsoDate,
): Promise<
  { ok: true; swap: EvaluatedSwap } | { ok: false; problem: SwapProblem }
> {
  if (input.date < today) return { ok: false, problem: "past" };
  if (input.date > lastPlannedDate(today)) {
    return { ok: false, problem: "no-plan" };
  }
  const week = await loadWeek(supabase, input.date, today);
  const day = week.planned.find((row) => row.date === input.date);
  if (!day) return { ok: false, problem: "no-plan" };
  if (week.finished.some((s) => s.date === input.date)) {
    return { ok: false, problem: "already-trained" };
  }

  let routine: Routine | null = null;
  let target: SwapTarget;
  let replacement: Replacement;
  let moveTo: PlannedRow | null = null;
  const choice = input.choice;
  switch (choice.kind) {
    case "routine": {
      routine = await getRoutine(supabase, choice.routineId);
      if (!routine) return { ok: false, problem: "no-routine" };
      target = {
        type: routine.type,
        title: routine.name,
        routineId: routine.id,
        minutes: input.minutes,
      };
      replacement = {
        kind: "session",
        type: routine.type,
        minutes: input.minutes,
        families: routine.families,
      };
      break;
    }
    case "type":
      target = {
        type: choice.type,
        title: SESSION_LABELS[choice.type],
        routineId: null,
        minutes: input.minutes,
      };
      replacement = {
        kind: "session",
        type: choice.type,
        minutes: input.minutes,
        families: [],
      };
      break;
    case "move":
      if (day.type === null) return { ok: false, problem: "rest-day" };
      moveTo = nextRestDay(week.planned, input.date, today);
      if (!moveTo) return { ok: false, problem: "no-free-day" };
      target = { type: null, title: null, routineId: null, minutes: null };
      replacement = { kind: "move", toDate: moveTo.date };
      break;
    case "rest":
      target = { type: null, title: null, routineId: null, minutes: null };
      replacement = { kind: "rest" };
      break;
  }

  const result = swapVerdict({
    targets: week.targets,
    done: week.finished,
    planned: week.planned.map(toPlannedDay),
    targetDate: input.date,
    replacement,
    reason: input.reason,
    today,
  });
  return { ok: true, swap: { week, day, target, moveTo, routine, result } };
}
