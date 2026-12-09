import "server-only";

import type { ExerciseEntry } from "@/lib/rules/workouts/last-time";
import type { LoggedSet } from "@/lib/rules/workouts/types";
import { createClient } from "@/lib/supabase/server";

import type { SessionType } from "./constants";

export const EXERCISE_COLUMNS =
  "id, name, slug, body_part, target, primary_muscles, secondary_muscles, equipment, movement_pattern, level, instructions, media_path, thumb_path, fallback_image_url, media_source, youtube_url";

export type ExerciseRow = {
  id: string;
  name: string;
  slug: string;
  body_part: string | null;
  target: string | null;
  primary_muscles: string[];
  secondary_muscles: string[];
  equipment: string | null;
  movement_pattern: string | null;
  level: string | null;
  instructions: string[];
  media_path: string | null;
  thumb_path: string | null;
  fallback_image_url: string | null;
  media_source: string | null;
  youtube_url: string | null;
};

export type SessionRow = {
  id: string;
  type: SessionType;
  date: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  rpe: number | null;
  notes: string | null;
  youtube_url: string | null;
  rounds: number | null;
  work_seconds: number | null;
  rest_seconds: number | null;
  routine_id: string | null;
  planned_session_id: string | null;
  video_id: string | null;
};

const SESSION_COLUMNS =
  "id, type, date, started_at, ended_at, duration_seconds, rpe, notes, youtube_url, rounds, work_seconds, rest_seconds, routine_id, planned_session_id, video_id";

export type SetRow = {
  id: string;
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  done: boolean;
  created_at: string;
};

export type SessionExerciseRow = {
  id: string;
  position: number;
  note: string | null;
  target_sets: number | null;
  target_reps: number | null;
  target_weight_kg: number | null;
  rest_seconds: number | null;
  exercise: ExerciseRow;
  sets: SetRow[];
};

export async function getActiveSession(
  userId: string,
): Promise<SessionRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_sessions")
    .select(SESSION_COLUMNS)
    .eq("user_id", userId)
    .is("ended_at", null)
    .maybeSingle();
  if (error) throw new Error("Could not load the active session.");
  return data as SessionRow | null;
}

export async function getSession(
  userId: string,
  sessionId: string,
): Promise<{ session: SessionRow; exercises: SessionExerciseRow[] } | null> {
  const supabase = await createClient();
  const [sessionResult, exercisesResult] = await Promise.all([
    supabase
      .from("workout_sessions")
      .select(SESSION_COLUMNS)
      .eq("user_id", userId)
      .eq("id", sessionId)
      .maybeSingle(),
    supabase
      .from("session_exercises")
      .select(
        `id, position, note, target_sets, target_reps, target_weight_kg, rest_seconds, exercise:exercises!inner(${EXERCISE_COLUMNS}), sets(id, set_number, weight_kg, reps, done, created_at)`,
      )
      .eq("user_id", userId)
      .eq("session_id", sessionId)
      .order("position")
      .order("set_number", { referencedTable: "sets" }),
  ]);
  if (sessionResult.error || exercisesResult.error) {
    throw new Error("Could not load the session.");
  }
  if (!sessionResult.data) return null;
  return {
    session: sessionResult.data as SessionRow,
    exercises: (exercisesResult.data ?? []) as unknown as SessionExerciseRow[],
  };
}

export async function getSessionsOn(
  userId: string,
  date: string,
): Promise<SessionRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_sessions")
    .select(SESSION_COLUMNS)
    .eq("user_id", userId)
    .eq("date", date)
    .order("started_at", { ascending: false });
  if (error) throw new Error("Could not load today's sessions.");
  return (data ?? []) as SessionRow[];
}

export async function getRecentSessions(
  userId: string,
  limit = 10,
): Promise<SessionRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_sessions")
    .select(SESSION_COLUMNS)
    .eq("user_id", userId)
    .not("ended_at", "is", null)
    .order("date", { ascending: false })
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load recent sessions.");
  return (data ?? []) as SessionRow[];
}

type HistoryRow = {
  session_id: string;
  exercise_id: string;
  target_reps: number | null;
  session: { date: string; started_at: string; rpe: number | null };
  sets: {
    weight_kg: number | null;
    reps: number | null;
    done: boolean;
    set_number: number;
  }[];
};

export type HistoryEntry = ExerciseEntry & { rpe: number | null };

/**
 * Finished history of one exercise, newest first. Only finished sessions count,
 * so today's unfinished session never feeds its own targets.
 */
export async function getExerciseHistory(
  userId: string,
  exerciseId: string,
  limit: number,
): Promise<HistoryEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("session_exercises")
    .select(
      "session_id, exercise_id, target_reps, session:workout_sessions!inner(date, started_at, rpe, ended_at), sets(weight_kg, reps, done, set_number)",
    )
    .eq("user_id", userId)
    .eq("exercise_id", exerciseId)
    .not("session.ended_at", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load exercise history.");
  return mergeBySession(
    ((data ?? []) as unknown as HistoryRow[]).map(toHistoryEntry),
  );
}

/** History for several exercises in parallel (a few rows each). */
export async function getHistories(
  userId: string,
  exerciseIds: readonly string[],
  perExercise = 3,
): Promise<Map<string, HistoryEntry[]>> {
  const unique = [...new Set(exerciseIds)];
  const histories = await Promise.all(
    unique.map((id) => getExerciseHistory(userId, id, perExercise)),
  );
  return new Map(unique.map((id, i) => [id, histories[i] ?? []]));
}

/** The same exercise twice in one session is one session of history, not two. */
function mergeBySession(entries: HistoryEntry[]): HistoryEntry[] {
  const bySession = new Map<string, HistoryEntry>();
  for (const entry of entries) {
    const seen = bySession.get(entry.sessionId);
    if (seen) seen.sets = [...seen.sets, ...entry.sets];
    else bySession.set(entry.sessionId, { ...entry });
  }
  return [...bySession.values()];
}

function toHistoryEntry(row: HistoryRow): HistoryEntry {
  const sets: LoggedSet[] = [...row.sets]
    .sort((a, b) => a.set_number - b.set_number)
    .map((s) => ({
      weightKg: s.weight_kg === null ? null : Number(s.weight_kg),
      reps: s.reps,
      done: s.done,
    }));
  return {
    sessionId: row.session_id,
    date: row.session.date,
    startedAt: row.session.started_at,
    targetReps: row.target_reps,
    rpe: row.session.rpe,
    sets,
  };
}

/** How often the user has done each exercise (for ranking swap options). */
export async function getExerciseUseCounts(
  userId: string,
  exerciseIds: readonly string[],
): Promise<Map<string, number>> {
  if (exerciseIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("session_exercises")
    .select("exercise_id")
    .eq("user_id", userId)
    .in("exercise_id", [...exerciseIds])
    .limit(1000);
  if (error) return new Map();
  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    counts.set(row.exercise_id, (counts.get(row.exercise_id) ?? 0) + 1);
  }
  return counts;
}

export async function getExerciseBySlug(
  slug: string,
): Promise<ExerciseRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exercises")
    .select(EXERCISE_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error("Could not load the exercise.");
  return data as ExerciseRow | null;
}

/** Exercises with the same movement pattern (or, for isolation work, the same target). */
export async function getSimilarExercises(
  exercise: Pick<ExerciseRow, "id" | "movement_pattern" | "target">,
  limit: number,
): Promise<ExerciseRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("exercises")
    .select(EXERCISE_COLUMNS)
    .neq("id", exercise.id);
  if (exercise.movement_pattern) {
    query = query.eq("movement_pattern", exercise.movement_pattern);
  } else if (exercise.target) {
    query = query.eq("target", exercise.target);
  } else {
    return [];
  }
  const { data, error } = await query.order("name").limit(limit);
  if (error) throw new Error("Could not load similar exercises.");
  return (data ?? []) as ExerciseRow[];
}

/** Escapes LIKE wildcards so user text matches literally. */
function likePattern(word: string): string {
  return `%${word.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function searchExercises(
  query: string,
  limit = 20,
): Promise<ExerciseRow[]> {
  // PostgREST also reads * as a wildcard in ilike values: treat it as a separator.
  const words = query
    .toLowerCase()
    .replaceAll("*", " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5);
  if (words.length === 0) return [];
  const supabase = await createClient();
  let builder = supabase.from("exercises").select(EXERCISE_COLUMNS);
  for (const word of words) builder = builder.ilike("name", likePattern(word));
  const { data, error } = await builder.order("name").limit(60);
  if (error) throw new Error("Search failed.");
  const first = words[0] ?? "";
  return ((data ?? []) as ExerciseRow[])
    .sort(
      (a, b) =>
        Number(!a.name.startsWith(first)) - Number(!b.name.startsWith(first)) ||
        a.name.length - b.name.length,
    )
    .slice(0, limit);
}
