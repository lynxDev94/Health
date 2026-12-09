import "server-only";

import type { IsoDate } from "@/lib/dates/iso-date";
import type { Family } from "@/lib/rules/planning/types";
import { watchUrl } from "@/lib/follow-along/video-url";
import type { createClient } from "@/lib/supabase/server";
import {
  SESSION_MODES,
  type SessionType,
  TIMED_DEFAULTS,
} from "@/lib/workouts/constants";
import { type HistoryEntry, getHistories } from "@/lib/workouts/queries";

import { startTargetKg } from "./start-targets";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type StartExercise = {
  exerciseId: string;
  movementPattern: string | null;
  equipment: string | null;
  targetSets: number;
  targetReps: number | null;
  restSeconds: number | null;
};

export type StartSpec = {
  type: SessionType;
  date: IsoDate;
  routineId: string | null;
  plannedSessionId: string | null;
  /** follow-along sessions: the video played */
  videoId?: string | null;
  /** YouTube classes: the link entered before Start */
  youtubeUrl?: string | null;
  exercises: readonly StartExercise[];
  timed: { rounds: number; workSeconds: number; restSeconds: number } | null;
  lighten: { family: Family; pct: number } | null;
};

export type StartResult =
  | { ok: true; sessionId: string; startedAt: string }
  | { ok: false; activeSessionId: string | null };

/**
 * Opens a session with its exercises and target weights from the progression rule.
 * With a session already open, returns its id instead (one active session per user).
 */
export async function startSessionFrom(
  supabase: Supabase,
  userId: string,
  spec: StartSpec,
): Promise<StartResult> {
  const timed =
    spec.timed ??
    (SESSION_MODES[spec.type] === "timed" && spec.exercises.length === 0
      ? TIMED_DEFAULTS[spec.type as keyof typeof TIMED_DEFAULTS]
      : null);

  // History doesn't depend on the new session: load it alongside the insert.
  // Without history the targets are simply left empty (the first set sets them).
  const historiesPromise: Promise<Map<string, HistoryEntry[]>> =
    spec.exercises.length > 0
      ? getHistories(
          userId,
          spec.exercises.map((e) => e.exerciseId),
        ).catch(() => new Map())
      : Promise.resolve(new Map());
  const { data: session, error } = await supabase
    .from("workout_sessions")
    .insert({
      type: spec.type,
      date: spec.date,
      routine_id: spec.routineId,
      planned_session_id: spec.plannedSessionId,
      video_id: spec.videoId ?? null,
      youtube_url: spec.videoId
        ? watchUrl(spec.videoId)
        : spec.youtubeUrl || null,
      rounds: timed?.rounds ?? null,
      work_seconds: timed?.workSeconds ?? null,
      rest_seconds: timed?.restSeconds ?? null,
    })
    .select("id, started_at")
    .single();
  if (error?.code === "23505") {
    const { data: active } = await supabase
      .from("workout_sessions")
      .select("id")
      .eq("user_id", userId)
      .is("ended_at", null)
      .maybeSingle();
    return { ok: false, activeSessionId: active?.id ?? null };
  }
  if (error || !session) return { ok: false, activeSessionId: null };
  const started = {
    ok: true,
    sessionId: session.id,
    startedAt: session.started_at,
  } as const;
  if (spec.exercises.length === 0) return started;

  const histories = await historiesPromise;
  const { error: exercisesError } = await supabase
    .from("session_exercises")
    .insert(
      spec.exercises.map((exercise, position) => {
        const history = histories.get(exercise.exerciseId) ?? [];
        return {
          session_id: session.id,
          exercise_id: exercise.exerciseId,
          position,
          target_sets: exercise.targetSets,
          target_reps: exercise.targetReps ?? history[0]?.targetReps ?? null,
          rest_seconds: exercise.restSeconds,
          target_weight_kg: startTargetKg({
            history,
            movementPattern: exercise.movementPattern,
            equipment: exercise.equipment,
            lighten: spec.lighten,
          }),
        };
      }),
    );
  if (exercisesError) {
    await supabase.from("workout_sessions").delete().eq("id", session.id);
    return { ok: false, activeSessionId: null };
  }
  return started;
}
