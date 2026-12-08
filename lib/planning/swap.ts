import "server-only";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import {
  type Replacement,
  type SwapReason,
  type SwapResult,
  swapVerdict,
} from "@/lib/rules/planning/swap-verdict";
import { swapOptions } from "@/lib/rules/planning/swap-options";
import type { createClient } from "@/lib/supabase/server";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";

import { MAX_WEEKS_AHEAD } from "./constants";
import { type PlannedRow, type Routine, getRoutine } from "./queries";
import type { SwapChoice } from "./schema";
import {
  type RowVerdict,
  type SwapRow,
  closestSwapMinutes,
  swapRows,
} from "./swap-rows";
import { changeText, checkLines, verdictSummary } from "./verdict-text";
import { weekdayName } from "./view-model";
import { type Week, loadWeek, toPlannedDay } from "./week";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** What the day becomes, ready to write. */
export type SwapTarget = {
  type: SessionType | null;
  title: string | null;
  routineId: string | null;
  minutes: number | null;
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

/** The day being swapped and its week, checked once for every choice. */
export type SwapContext = { week: Week; day: PlannedRow; today: IsoDate };

/** A routine as the swap rules need it (the full routine or a list entry). */
export type SwapRoutine = Pick<Routine, "id" | "name" | "type" | "families">;

export async function loadSwapContext(
  supabase: Supabase,
  date: IsoDate,
  today: IsoDate,
): Promise<
  { ok: true; context: SwapContext } | { ok: false; problem: SwapProblem }
> {
  if (date < today) return { ok: false, problem: "past" };
  if (date > lastPlannedDate(today)) return { ok: false, problem: "no-plan" };
  const week = await loadWeek(supabase, date, today);
  const day = week.planned.find((row) => row.date === date);
  if (!day) return { ok: false, problem: "no-plan" };
  if (week.finished.some((s) => s.date === date)) {
    return { ok: false, problem: "already-trained" };
  }
  return { ok: true, context: { week, day, today } };
}

export type ChoiceResult = {
  target: SwapTarget;
  /** for a move: the day the session goes to */
  moveTo: PlannedRow | null;
  result: SwapResult;
};

/**
 * Applies one choice to the loaded week and runs the swap rules. Pure, so the swap
 * screen can show a verdict for every option and length without more queries.
 * `routine` is the chosen routine for a "routine" choice (null if it no longer exists).
 */
export function evaluateChoice(
  context: SwapContext,
  input: {
    choice: SwapChoice;
    routine: SwapRoutine | null;
    reason: SwapReason | null;
    minutes: number;
  },
): { ok: true; value: ChoiceResult } | { ok: false; problem: SwapProblem } {
  const { week, day, today } = context;
  let target: SwapTarget;
  let replacement: Replacement;
  let moveTo: PlannedRow | null = null;
  const { choice, routine } = input;
  switch (choice.kind) {
    case "routine":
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
      moveTo = nextRestDay(week.planned, day.date, today);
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
    targetDate: day.date,
    replacement,
    reason: input.reason,
    today,
  });
  return { ok: true, value: { target, moveTo, result } };
}

/**
 * Loads the week and evaluates one choice from scratch: what the action that saves a
 * swap runs, so the client never decides the verdict.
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
  | { ok: true; swap: SwapContext & ChoiceResult }
  | { ok: false; problem: SwapProblem }
> {
  const [loaded, routine] = await Promise.all([
    loadSwapContext(supabase, input.date, today),
    input.choice.kind === "routine"
      ? getRoutine(supabase, input.choice.routineId)
      : null,
  ]);
  if (!loaded.ok) return loaded;
  const evaluated = evaluateChoice(loaded.context, { ...input, routine });
  if (!evaluated.ok) return evaluated;
  return { ok: true, swap: { ...loaded.context, ...evaluated.value } };
}

export function rowVerdict(
  evaluated:
    { ok: true; value: ChoiceResult } | { ok: false; problem: SwapProblem },
): RowVerdict {
  if (!evaluated.ok) {
    return { ok: false, problem: SWAP_PROBLEMS[evaluated.problem] };
  }
  const { result } = evaluated.value;
  return {
    ok: true,
    verdict: result.verdict,
    summary: verdictSummary(result),
    lines: checkLines(result),
    changes: result.changes.map((change) => ({
      id: change.plannedSessionId,
      text: changeText(change),
    })),
    changeDay: result.changes[0] ? weekdayName(result.changes[0].date) : null,
  };
}

/**
 * The swap screen's rows for a loaded day: the user's routines (not the planned one),
 * the timer types, "Move it" (training days with a free day later this week) and
 * "Rest" (training days only), each with its verdicts.
 */
export function buildSwapRows(
  context: SwapContext,
  routines: readonly SwapRoutineWithCount[],
): SwapRow[] {
  const { week, day, today } = context;
  const isRestDay = day.type === null;
  const moveTo = isRestDay ? null : nextRestDay(week.planned, day.date, today);
  const options = swapOptions({
    routines: routines.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      families: r.families,
      exerciseCount: r.exerciseCount,
    })),
    reason: null,
    nextRestDate: moveTo?.date ?? null,
    plannedRoutineId: day.routineId,
  }).filter((o) => !(isRestDay && o.kind === "rest"));
  const byId = new Map(routines.map((r) => [r.id, r]));
  return swapRows(
    options,
    moveTo?.date ?? null,
    (choice, minutes) =>
      rowVerdict(
        evaluateChoice(context, {
          choice,
          routine:
            choice.kind === "routine"
              ? (byId.get(choice.routineId) ?? null)
              : null,
          reason: null,
          minutes,
        }),
      ),
    day.minutes ?? closestSwapMinutes(null),
  );
}

export type SwapRoutineWithCount = SwapRoutine & { exerciseCount: number };
