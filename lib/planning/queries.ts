import "server-only";

import type { IsoDate } from "@/lib/dates/iso-date";
import { familiesOf } from "@/lib/rules/planning/families";
import type { TemplateDay } from "@/lib/rules/planning/plan-from-template";
import type {
  DoneSession,
  Family,
  PlanStatus,
  WeeklyTargets,
} from "@/lib/rules/planning/types";
import { sessionLoad } from "@/lib/rules/workouts/session-load";
import type { createClient } from "@/lib/supabase/server";
import { SESSION_TYPES, type SessionType } from "@/lib/workouts/constants";

import { DEFAULT_TARGETS } from "./constants";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type ProgramRow = { id: string; name: string; is_active: boolean };

export async function getPrograms(supabase: Supabase): Promise<ProgramRow[]> {
  const { data, error } = await supabase
    .from("programs")
    .select("id, name, is_active")
    .order("created_at");
  if (error) throw new Error("Could not load programs.");
  return data ?? [];
}

type TargetsRow = {
  strength_sessions: number;
  conditioning_sessions: number;
  mobility_sessions: number;
  load_target: number;
  push_target: number;
  pull_target: number;
  squat_target: number;
  hinge_target: number;
};

export function toTargets(row: TargetsRow | null): WeeklyTargets {
  if (!row) return DEFAULT_TARGETS;
  return {
    strength: row.strength_sessions,
    conditioning: row.conditioning_sessions,
    mobility: row.mobility_sessions,
    load: row.load_target,
    families: {
      push: row.push_target,
      pull: row.pull_target,
      squat: row.squat_target,
      hinge: row.hinge_target,
    },
  };
}

const TARGET_COLUMNS =
  "strength_sessions, conditioning_sessions, mobility_sessions, load_target, push_target, pull_target, squat_target, hinge_target";

/** The active program and its targets in one request (null when there is none yet). */
export async function getActiveProgramWithTargets(
  supabase: Supabase,
): Promise<{ id: string; targets: WeeklyTargets } | null> {
  const { data, error } = await supabase
    .from("programs")
    .select(`id, weekly_targets(${TARGET_COLUMNS})`)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error("Could not load the active program.");
  if (!data) return null;
  const targets = data.weekly_targets as unknown as
    TargetsRow | TargetsRow[] | null;
  return {
    id: data.id,
    targets: toTargets(Array.isArray(targets) ? (targets[0] ?? null) : targets),
  };
}

export async function getTargets(
  supabase: Supabase,
  programId: string,
): Promise<WeeklyTargets> {
  const { data, error } = await supabase
    .from("weekly_targets")
    .select(
      "strength_sessions, conditioning_sessions, mobility_sessions, load_target, push_target, pull_target, squat_target, hinge_target",
    )
    .eq("program_id", programId)
    .maybeSingle();
  if (error) throw new Error("Could not load the weekly targets.");
  return toTargets(data);
}

export async function getTemplate(
  supabase: Supabase,
  programId: string,
): Promise<TemplateDay[]> {
  const { data, error } = await supabase
    .from("weekly_template_days")
    .select("weekday, type, title, routine_id, video_id, minutes, note")
    .eq("program_id", programId)
    .order("weekday");
  if (error) throw new Error("Could not load the weekly template.");
  return (data ?? []).map((row) => ({
    weekday: row.weekday,
    type: row.type as SessionType | null,
    title: row.title,
    routineId: row.routine_id,
    videoId: row.video_id,
    minutes: row.minutes,
    note: row.note,
  }));
}

export type RoutineExercise = {
  id: string;
  exerciseId: string;
  name: string;
  equipment: string | null;
  movementPattern: string | null;
  position: number;
  targetSets: number;
  targetReps: number;
  restSeconds: number | null;
};

export type Routine = {
  id: string;
  name: string;
  type: SessionType;
  exercises: RoutineExercise[];
  families: Family[];
};

type RoutineQueryRow = {
  id: string;
  name: string;
  type: string;
  routine_exercises: {
    id: string;
    exercise_id: string;
    position: number;
    target_sets: number;
    target_reps: number;
    rest_seconds: number | null;
    exercise: {
      name: string;
      equipment: string | null;
      movement_pattern: string | null;
    };
  }[];
};

const ROUTINE_SELECT =
  "id, name, type, routine_exercises(id, exercise_id, position, target_sets, target_reps, rest_seconds, exercise:exercises!inner(name, equipment, movement_pattern))";

function toRoutine(row: RoutineQueryRow): Routine {
  const exercises = [...row.routine_exercises]
    .sort((a, b) => a.position - b.position)
    .map((e) => ({
      id: e.id,
      exerciseId: e.exercise_id,
      name: e.exercise.name,
      equipment: e.exercise.equipment,
      movementPattern: e.exercise.movement_pattern,
      position: e.position,
      targetSets: e.target_sets,
      targetReps: e.target_reps,
      restSeconds: e.rest_seconds,
    }));
  return {
    id: row.id,
    name: row.name,
    type: row.type as SessionType,
    exercises,
    families: familiesOf(exercises.map((e) => e.movementPattern)),
  };
}

export async function getRoutines(supabase: Supabase): Promise<Routine[]> {
  const { data, error } = await supabase
    .from("routines")
    .select(ROUTINE_SELECT)
    .order("name");
  if (error) throw new Error("Could not load routines.");
  return ((data ?? []) as unknown as RoutineQueryRow[]).map(toRoutine);
}

export async function getRoutine(
  supabase: Supabase,
  routineId: string,
): Promise<Routine | null> {
  const { data, error } = await supabase
    .from("routines")
    .select(ROUTINE_SELECT)
    .eq("id", routineId)
    .maybeSingle();
  if (error) throw new Error("Could not load the routine.");
  return data ? toRoutine(data as unknown as RoutineQueryRow) : null;
}

export type PlannedRow = {
  id: string;
  date: IsoDate;
  programId: string | null;
  type: SessionType | null;
  title: string | null;
  routineId: string | null;
  routineName: string | null;
  /** the routine's exercises in order (for Today's summary) */
  routineExercises: { name: string; targetSets: number; targetReps: number }[];
  minutes: number | null;
  note: string | null;
  source: "template" | "edited" | "swapped" | "moved";
  status: PlanStatus;
  missedHandledAt: string | null;
  /**
   * What was planned before a swap or move (type null: nothing, or a rest day), where
   * that went (movedTo) and where this day's session came from (movedFrom).
   */
  swappedFrom: {
    type: SessionType | null;
    title: string | null;
    routineName: string | null;
    movedTo: IsoDate | null;
    movedFrom: IsoDate | null;
  } | null;
  swapReason: string | null;
  lightenFamily: Family | null;
  lightenPct: number | null;
  families: Family[];
};

type PlannedQueryRow = {
  id: string;
  date: string;
  program_id: string | null;
  type: string | null;
  title: string | null;
  routine_id: string | null;
  minutes: number | null;
  note: string | null;
  source: string;
  status: string;
  missed_handled_at: string | null;
  swapped_from: unknown;
  swap_reason: string | null;
  lighten_family: string | null;
  lighten_pct: number | null;
  routine: {
    name: string;
    routine_exercises: {
      position: number;
      target_sets: number;
      target_reps: number;
      exercise: { name: string; movement_pattern: string | null };
    }[];
  } | null;
};

function toSwappedFrom(value: unknown): PlannedRow["swappedFrom"] {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const text = (key: string): string | null => {
    const field = record[key];
    return typeof field === "string" ? field : null;
  };
  const type = text("type");
  return {
    type: SESSION_TYPES.find((t) => t === type) ?? null,
    title: text("title"),
    routineName: text("routine_name"),
    movedTo: text("moved_to"),
    movedFrom: text("moved_from"),
  };
}

/**
 * A signal that opts a read out of Next's per-render fetch memoization. A page that
 * writes (plans missing days) and then reads the same query again would otherwise get
 * the answer from before the write.
 */
export function freshRead(): AbortSignal {
  return new AbortController().signal;
}

export async function getPlannedRange(
  supabase: Supabase,
  from: IsoDate,
  to: IsoDate,
  options: { fresh?: boolean } = {},
): Promise<PlannedRow[]> {
  let query = supabase
    .from("planned_sessions")
    .select(
      "id, date, program_id, type, title, routine_id, minutes, note, source, status, missed_handled_at, swapped_from, swap_reason, lighten_family, lighten_pct, routine:routines(name, routine_exercises(position, target_sets, target_reps, exercise:exercises!inner(name, movement_pattern)))",
    )
    .gte("date", from)
    .lte("date", to)
    .order("date");
  if (options.fresh) query = query.abortSignal(freshRead());
  const { data, error } = await query;
  if (error) throw new Error("Could not load the plan.");
  return ((data ?? []) as unknown as PlannedQueryRow[]).map((row) => ({
    id: row.id,
    date: row.date,
    programId: row.program_id,
    type: row.type as SessionType | null,
    title: row.title,
    routineId: row.routine_id,
    routineName: row.routine?.name ?? null,
    routineExercises: [...(row.routine?.routine_exercises ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((e) => ({
        name: e.exercise.name,
        targetSets: e.target_sets,
        targetReps: e.target_reps,
      })),
    minutes: row.minutes,
    note: row.note,
    source: row.source as PlannedRow["source"],
    status: row.status as PlanStatus,
    missedHandledAt: row.missed_handled_at,
    swappedFrom: toSwappedFrom(row.swapped_from),
    swapReason: row.swap_reason,
    lightenFamily: row.lighten_family as Family | null,
    lightenPct: row.lighten_pct,
    families: row.type
      ? familiesOf(
          (row.routine?.routine_exercises ?? []).map(
            (e) => e.exercise.movement_pattern,
          ),
        )
      : [],
  }));
}

export type FinishedSession = DoneSession & {
  durationSeconds: number | null;
  rpe: number | null;
  plannedSessionId: string | null;
  routineId: string | null;
};

type DoneQueryRow = {
  id: string;
  date: string;
  type: string;
  rpe: number | null;
  duration_seconds: number | null;
  planned_session_id: string | null;
  routine_id: string | null;
  session_exercises: {
    exercise: { movement_pattern: string | null };
    sets: { done: boolean }[];
  }[];
};

/** Finished sessions in a date range, with the families their completed sets cover. */
export async function getFinishedRange(
  supabase: Supabase,
  from: IsoDate,
  to: IsoDate,
): Promise<FinishedSession[]> {
  const { data, error } = await supabase
    .from("workout_sessions")
    .select(
      "id, date, type, rpe, duration_seconds, planned_session_id, routine_id, session_exercises(exercise:exercises!inner(movement_pattern), sets(done))",
    )
    .not("ended_at", "is", null)
    .gte("date", from)
    .lte("date", to)
    .order("started_at");
  if (error) throw new Error("Could not load finished sessions.");
  return ((data ?? []) as unknown as DoneQueryRow[]).map((row) => ({
    id: row.id,
    date: row.date,
    type: row.type as SessionType,
    rpe: row.rpe,
    durationSeconds: row.duration_seconds,
    plannedSessionId: row.planned_session_id,
    routineId: row.routine_id,
    load: rowLoad(row),
    families: familiesOf(
      row.session_exercises
        .filter((e) => e.sets.some((s) => s.done))
        .map((e) => e.exercise.movement_pattern),
    ),
  }));
}

/** Total training load (minutes × effort) of the finished sessions in a date range. */
export async function getLoadInRange(
  supabase: Supabase,
  from: IsoDate,
  to: IsoDate,
): Promise<number> {
  const { data, error } = await supabase
    .from("workout_sessions")
    .select("rpe, duration_seconds")
    .not("ended_at", "is", null)
    .gte("date", from)
    .lte("date", to);
  if (error) throw new Error("Could not load the training load.");
  return (data ?? []).reduce((sum, row) => sum + rowLoad(row), 0);
}

/** A finished session's load (minutes × effort); 0 while effort or length is missing. */
function rowLoad(row: {
  rpe: number | null;
  duration_seconds: number | null;
}): number {
  return row.rpe !== null && row.duration_seconds !== null
    ? sessionLoad({ rpe: row.rpe, durationSeconds: row.duration_seconds })
    : 0;
}
