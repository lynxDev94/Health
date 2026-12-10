"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { findVideo } from "@/lib/follow-along/queries";
import {
  type FollowAlongLogInput,
  followAlongLogSchema,
} from "@/lib/follow-along/schema";
import { type IsoDate } from "@/lib/dates/iso-date";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { isInEditWindow } from "@/lib/rules/dates/edit-window";
import { type DayPlan, planToLink } from "@/lib/rules/planning/plan-to-link";
import { resolveExerciseMedia } from "@/lib/exercises/media";
import { ensurePlan } from "@/lib/planning/ensure";
import { type Routine, getRoutine } from "@/lib/planning/queries";
import { routineFromSession } from "@/lib/planning/routine-from-session";
import { routineNameSchema } from "@/lib/planning/schema";
import {
  type StartExercise,
  type StartResult,
  startSessionFrom,
} from "@/lib/planning/start-session";
import {
  filtersQuery,
  lengthForMinutes,
  loggedSeconds,
} from "@/lib/rules/follow-along/library";
import type { Family } from "@/lib/rules/planning/types";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_TARGET_SETS,
  FINISH_TIME_ERRORS,
  MAX_EXERCISES_PER_SESSION,
  MAX_SETS_PER_EXERCISE,
  SESSION_MODES,
  TIMED_DEFAULTS,
  type SessionType,
} from "@/lib/workouts/constants";
import { finishTimes, isLongSession } from "@/lib/rules/workouts/finish-time";
import { nextTarget } from "@/lib/rules/workouts/progression";
import {
  getExerciseHistory,
  getExerciseUseCounts,
  getHistories,
  getSimilarExercises,
  searchExercises as searchExerciseRows,
} from "@/lib/workouts/queries";
import { capitalise, summarise } from "@/lib/workouts/view-model";
import {
  type DraftInput,
  type DraftManualLogInput,
  type FinishInput,
  type ManualLogInput,
  type UnfinishedLogInput,
  draftManualLogSchema,
  draftSchema,
  draftTypeSchema,
  exerciseIdSchema,
  finishSchema,
  manualLogSchema,
  noteSchema,
  searchQuerySchema,
  sessionTypeSchema,
  setValuesSchema,
  unfinishedLogSchema,
  uuidSchema,
} from "@/lib/workouts/schema";
import { isPastUnfinishedWindow } from "@/lib/rules/workouts/unfinished-session";

export type ActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const SESSION_FINISHED = "This session has finished.";

/** The workout triggers raise 42501 when the session has already finished. */
function writeError(error: { code?: string }): string {
  return error.code === "42501" ? SESSION_FINISHED : SAVE_FAILED;
}
const INVALID = "Invalid request.";

async function context() {
  const user = await requireAppUser();
  return {
    user,
    today: userToday(user),
    supabase: await createClient(),
  };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The caller's active session, if `sessionId` is it. Finished sessions can't be edited. */
async function isActiveSession(
  supabase: Supabase,
  userId: string,
  sessionId: string,
) {
  const { data } = await supabase
    .from("workout_sessions")
    .select("id")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .is("ended_at", null)
    .maybeSingle();
  return data !== null;
}

/** Session id of a session exercise, if it belongs to the caller's active session. */
async function activeSessionOf(
  supabase: Supabase,
  userId: string,
  sessionExerciseId: string,
) {
  const { data } = await supabase
    .from("session_exercises")
    .select("session_id, session:workout_sessions!inner(ended_at)")
    .eq("id", sessionExerciseId)
    .eq("user_id", userId)
    .is("session.ended_at", null)
    .maybeSingle();
  return data?.session_id ?? null;
}

export async function startSession(type: SessionType): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const parsed = sessionTypeSchema.safeParse(type);
  if (!parsed.success) return { ok: false, error: INVALID };
  // A follow-along starts from a video in the library.
  if (parsed.data === "follow_along") redirect("/train/follow-along");
  // A timer or stopwatch opens as a draft: the session is created on Start.
  const draftType = draftTypeSchema.safeParse(parsed.data);
  if (draftType.success) redirect(`/train/new/${draftType.data}`);

  const timed =
    SESSION_MODES[parsed.data] === "timed"
      ? TIMED_DEFAULTS[parsed.data as keyof typeof TIMED_DEFAULTS]
      : null;
  const { data, error } = await supabase
    .from("workout_sessions")
    .insert({
      type: parsed.data,
      date: today,
      rounds: timed?.rounds ?? null,
      work_seconds: timed?.workSeconds ?? null,
      rest_seconds: timed?.restSeconds ?? null,
    })
    .select("id")
    .single();

  if (error?.code === "23505") {
    // One active session per user: resume it instead.
    const { data: active } = await supabase
      .from("workout_sessions")
      .select("id")
      .eq("user_id", user.id)
      .is("ended_at", null)
      .maybeSingle();
    if (active) redirect(`/train/${active.id}`);
  }
  if (error || !data) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  redirect(`/train/${data.id}`);
}

/**
 * Reps to aim for, saved on the slot so the progression rule can later tell a hit from
 * a miss. From the last finished session; null the first time (the first set sets it).
 */
async function targetRepsFor(userId: string, exerciseId: string) {
  const history = await getExerciseHistory(userId, exerciseId, 2);
  const progression = nextTarget({
    history: history.map((h) => ({
      targetReps: h.targetReps,
      sets: h.sets,
      rpe: h.rpe,
    })),
    lowerBody: false,
    kettlebell: false,
  });
  return progression?.target.reps ?? null;
}

export async function addExercise(
  sessionId: string,
  exerciseId: string,
): Promise<ActionResult> {
  const { user, supabase } = await context();
  const session = uuidSchema.safeParse(sessionId);
  const exercise = exerciseIdSchema.safeParse(exerciseId);
  if (!session.success || !exercise.success)
    return { ok: false, error: INVALID };
  if (!(await isActiveSession(supabase, user.id, session.data))) {
    return { ok: false, error: "This session has finished." };
  }

  const { data: existing } = await supabase
    .from("session_exercises")
    .select("position")
    .eq("session_id", session.data)
    .order("position", { ascending: false })
    .limit(1);
  const nextPosition = (existing?.[0]?.position ?? -1) + 1;
  if (nextPosition >= MAX_EXERCISES_PER_SESSION) {
    return {
      ok: false,
      error: `Up to ${MAX_EXERCISES_PER_SESSION} exercises per session.`,
    };
  }

  const { error } = await supabase.from("session_exercises").insert({
    session_id: session.data,
    exercise_id: exercise.data,
    position: nextPosition,
    target_sets: DEFAULT_TARGET_SETS,
    target_reps: await targetRepsFor(user.id, exercise.data),
  });
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

export async function removeExercise(
  sessionExerciseId: string,
): Promise<ActionResult> {
  const { user, supabase } = await context();
  const id = uuidSchema.safeParse(sessionExerciseId);
  if (!id.success) return { ok: false, error: INVALID };
  if (!(await activeSessionOf(supabase, user.id, id.data)))
    return { ok: false, error: INVALID };

  const { error } = await supabase
    .from("session_exercises")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

export async function swapExercise(
  sessionExerciseId: string,
  exerciseId: string,
): Promise<ActionResult> {
  const { user, supabase } = await context();
  const id = uuidSchema.safeParse(sessionExerciseId);
  const exercise = exerciseIdSchema.safeParse(exerciseId);
  if (!id.success || !exercise.success) return { ok: false, error: INVALID };
  if (!(await activeSessionOf(supabase, user.id, id.data)))
    return { ok: false, error: INVALID };

  // Update first: if it fails, the logged sets are still there. A no-op swap keeps them.
  const { data: updated, error } = await supabase
    .from("session_exercises")
    .update({
      exercise_id: exercise.data,
      note: null,
      target_reps: await targetRepsFor(user.id, exercise.data),
    })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .neq("exercise_id", exercise.data)
    .select("id");
  if (error) return { ok: false, error: writeError(error) };
  if (!updated?.length) return { ok: true };

  // Sets logged for the old exercise don't belong to the new one.
  const { error: deleteError } = await supabase
    .from("sets")
    .delete()
    .eq("session_exercise_id", id.data)
    .eq("user_id", user.id);
  if (deleteError) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

export async function addSet(
  sessionExerciseId: string,
  weightKg: number | null,
  reps: number | null,
): Promise<ActionResult> {
  const { supabase } = await context();
  const id = uuidSchema.safeParse(sessionExerciseId);
  const values = setValuesSchema
    .pick({ weightKg: true, reps: true })
    .safeParse({ weightKg, reps });
  if (!id.success || !values.success) return { ok: false, error: INVALID };
  // Ownership and "session still open" are enforced by RLS and the sets trigger.
  const { data: last } = await supabase
    .from("sets")
    .select("set_number, weight_kg, reps")
    .eq("session_exercise_id", id.data)
    .order("set_number", { ascending: false })
    .limit(1);
  const setNumber = (last?.[0]?.set_number ?? 0) + 1;
  if (setNumber > MAX_SETS_PER_EXERCISE) {
    return {
      ok: false,
      error: `Up to ${MAX_SETS_PER_EXERCISE} sets per exercise.`,
    };
  }

  const { error } = await supabase.from("sets").insert({
    session_exercise_id: id.data,
    set_number: setNumber,
    // Copy the previous set (its latest saved values); the client's suggestion otherwise.
    weight_kg: last?.[0] ? last[0].weight_kg : values.data.weightKg,
    reps: last?.[0] ? last[0].reps : values.data.reps,
  });
  if (error) return { ok: false, error: writeError(error) };

  refresh();
  return { ok: true };
}

/** Saves a set's weight, reps and done state (sets, not toggles: retries are safe). */
export async function saveSet(input: {
  setId: string;
  weightKg: number | string | null;
  reps: number | string | null;
  done: boolean;
}): Promise<ActionResult> {
  const { user, supabase } = await context();
  const parsed = setValuesSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "Check the weight and reps." };

  // One statement: RLS limits it to the caller's sets, and the sets trigger refuses
  // changes once the session has finished.
  const { data, error } = await supabase
    .from("sets")
    .update({
      weight_kg: parsed.data.weightKg,
      reps: parsed.data.reps,
      done: parsed.data.done,
    })
    .eq("id", parsed.data.setId)
    .eq("user_id", user.id)
    .select("id");
  if (error) return { ok: false, error: writeError(error) };
  if (!data?.length) return { ok: false, error: INVALID };

  refresh();
  return { ok: true };
}

export async function deleteSet(setId: string): Promise<ActionResult> {
  const { user, supabase } = await context();
  const id = uuidSchema.safeParse(setId);
  if (!id.success) return { ok: false, error: INVALID };

  const { data: row } = await supabase
    .from("sets")
    .select("session_exercise_id")
    .eq("id", id.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (
    !row ||
    !(await activeSessionOf(supabase, user.id, row.session_exercise_id))
  ) {
    return { ok: false, error: INVALID };
  }

  const { error } = await supabase
    .from("sets")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

export async function saveExerciseNote(
  sessionExerciseId: string,
  note: string,
): Promise<ActionResult> {
  const { user, supabase } = await context();
  const id = uuidSchema.safeParse(sessionExerciseId);
  const text = noteSchema.safeParse(note);
  if (!id.success || !text.success)
    return { ok: false, error: "Keep the note short." };
  if (!(await activeSessionOf(supabase, user.id, id.data)))
    return { ok: false, error: INVALID };

  const { error } = await supabase
    .from("session_exercises")
    .update({ note: text.data || null })
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

export async function finishSession(input: FinishInput): Promise<ActionResult> {
  const { user, supabase } = await context();
  const parsed = finishSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  }
  const { sessionId, rpe, notes, activeSeconds, endedAt, timed, youtubeUrl } =
    parsed.data;

  const { data: session } = await supabase
    .from("workout_sessions")
    .select("started_at, type, video_id")
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .is("ended_at", null)
    .maybeSingle();
  if (!session)
    return { ok: false, error: "This session has already finished." };
  if (session.type === "youtube" && !youtubeUrl) {
    return { ok: false, error: "Add the YouTube link for this class." };
  }

  const times = finishTimes({
    startedAtMs: Date.parse(session.started_at),
    nowMs: Date.now(),
    activeSeconds: await cappedToVideo(
      supabase,
      session.video_id,
      activeSeconds,
    ),
    confirmedEndMs: endedAt === undefined ? undefined : Date.parse(endedAt),
  });
  if (!times.ok) return { ok: false, error: FINISH_TIME_ERRORS[times.reason] };

  const { error } = await supabase
    .from("workout_sessions")
    .update({
      ended_at: new Date(times.endedAtMs).toISOString(),
      duration_seconds: times.durationSeconds,
      rpe,
      notes: notes || null,
      ...(timed
        ? {
            rounds: timed.rounds,
            work_seconds: timed.workSeconds,
            rest_seconds: timed.restSeconds,
          }
        : {}),
      ...(youtubeUrl !== undefined ? { youtube_url: youtubeUrl || null } : {}),
    })
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .is("ended_at", null);
  if (error) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  redirect("/");
}

/** A follow-along logs at most its video's length (own videos: their rounded minutes). */
async function cappedToVideo(
  supabase: Supabase,
  videoId: string | null,
  activeSeconds: number | undefined,
): Promise<number | undefined> {
  if (!videoId || activeSeconds === undefined) return activeSeconds;
  const video = await findVideo(supabase, videoId);
  if (!video) return activeSeconds;
  return loggedSeconds({
    watchedSeconds: activeSeconds,
    videoSeconds: video.own ? video.seconds + 30 : video.seconds,
  });
}

/**
 * Finishes an interval or stopwatch session that was done without the timer (a class,
 * a video): the entered minutes are the duration, not capped by the wall clock.
 */
export async function logSessionManually(
  input: ManualLogInput,
): Promise<ActionResult> {
  const { user, supabase } = await context();
  const parsed = manualLogSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  }
  const { sessionId, durationMinutes, rpe, notes, youtubeUrl } = parsed.data;

  const { data: session } = await supabase
    .from("workout_sessions")
    .select("started_at, type")
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .is("ended_at", null)
    .maybeSingle();
  if (!session)
    return { ok: false, error: "This session has already finished." };
  if (SESSION_MODES[session.type as SessionType] === "sets") {
    return { ok: false, error: "Log a gym session set by set." };
  }
  // Its date is the day it was opened: a forgotten session would credit the wrong day.
  if (isLongSession(Date.parse(session.started_at), Date.now())) {
    return {
      ok: false,
      error:
        "This session was opened over 4 hours ago. Discard it and start a new one, so the workout counts for the right day.",
    };
  }
  if (session.type === "youtube" && !youtubeUrl) {
    return { ok: false, error: "Add the YouTube link for this class." };
  }

  const { error } = await supabase
    .from("workout_sessions")
    .update({
      // The database requires ended_at >= started_at (its own clock).
      ended_at: new Date(
        Math.max(Date.now(), Date.parse(session.started_at)),
      ).toISOString(),
      duration_seconds: durationMinutes * 60,
      rpe,
      notes: notes || null,
      ...(youtubeUrl !== undefined ? { youtube_url: youtubeUrl || null } : {}),
    })
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .is("ended_at", null);
  if (error) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  redirect("/");
}

/**
 * Deletes an active session the user doesn't want to keep, then goes to Train (or
 * stays on Today, for the unfinished-session card there).
 */
export async function discardSession(
  sessionId: string,
  after: "train" | "today" = "train",
): Promise<ActionResult> {
  const { user, supabase } = await context();
  const id = uuidSchema.safeParse(sessionId);
  if (!id.success) return { ok: false, error: INVALID };
  const then = z.enum(["train", "today"]).catch("train").parse(after);

  const { error } = await supabase
    .from("workout_sessions")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("ended_at", null);
  if (error) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  redirect(then === "today" ? "/" : "/train");
}

export type ExerciseOption = {
  id: string;
  name: string;
  equipment: string | null;
  detail: string;
  thumbSrc: string | null;
  /** shown under the list when any thumbnail is Gym visual media */
  attribution: string | null;
  bestMatch: boolean;
};

export async function searchExercises(
  query: string,
): Promise<ExerciseOption[]> {
  const { supabase } = await context();
  const parsed = searchQuerySchema.safeParse(query);
  if (!parsed.success) return [];
  const rows = await searchExerciseRows(parsed.data);
  const media = await resolveExerciseMedia(supabase, rows, {
    thumbsOnly: true,
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    equipment: row.equipment,
    detail: [row.equipment ? capitalise(row.equipment) : null, row.target]
      .filter(Boolean)
      .join(" · "),
    thumbSrc: media.get(row.id)?.thumbSrc ?? null,
    attribution: media.get(row.id)?.attribution ?? null,
    bestMatch: false,
  }));
}

/**
 * Swap options: same movement pattern (or target muscle for isolation work),
 * same primary muscle first, then the ones the user has done most.
 */
export async function getSwapOptions(
  sessionExerciseId: string,
): Promise<ExerciseOption[]> {
  const { user, supabase } = await context();
  const id = uuidSchema.safeParse(sessionExerciseId);
  if (!id.success) return [];

  const { data: current } = await supabase
    .from("session_exercises")
    .select("exercise:exercises!inner(id, movement_pattern, target)")
    .eq("id", id.data)
    .eq("user_id", user.id)
    .maybeSingle();
  const exercise = current?.exercise as
    | { id: string; movement_pattern: string | null; target: string | null }
    | undefined;
  if (!exercise) return [];

  const candidates = await getSimilarExercises(exercise, 200);
  const counts = await getExerciseUseCounts(
    user.id,
    candidates.map((c) => c.id),
  );
  const ranked = candidates
    .map((c) => ({
      row: c,
      score:
        (c.target === exercise.target ? 1000 : 0) +
        Math.min(counts.get(c.id) ?? 0, 999),
    }))
    .sort((a, b) => b.score - a.score || a.row.name.length - b.row.name.length)
    .slice(0, 40)
    .map((r) => r.row);

  const usedIds = ranked
    .filter((r) => (counts.get(r.id) ?? 0) > 0)
    .map((r) => r.id);
  const [media, histories] = await Promise.all([
    resolveExerciseMedia(supabase, ranked, { thumbsOnly: true }),
    getHistories(user.id, usedIds.slice(0, 8), 1),
  ]);

  return ranked.map((row, index) => {
    const last = histories.get(row.id)?.[0];
    const lastText = last ? summarise(last.sets) : null;
    return {
      id: row.id,
      name: row.name,
      equipment: row.equipment,
      detail: [
        row.equipment ? capitalise(row.equipment) : null,
        lastText ? `last: ${lastText}` : "no history yet",
      ]
        .filter(Boolean)
        .join(" · "),
      thumbSrc: media.get(row.id)?.thumbSrc ?? null,
      attribution: media.get(row.id)?.attribution ?? null,
      bestMatch: index === 0,
    };
  });
}

const START_FAILED = "Couldn't start the workout. Try again.";

/** Starts today's planned session, with the routine's exercises and target weights. */
export async function startPlannedSession(): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const todaysPlan = () =>
    supabase
      .from("planned_sessions")
      .select(
        "id, type, routine_id, video_id, minutes, lighten_family, lighten_pct",
      )
      .eq("date", today)
      .maybeSingle();
  let { data: planned } = await todaysPlan();
  if (!planned) {
    // Usually Today or Train already planned the week; only then plan it now.
    await ensurePlan(supabase, today, today);
    ({ data: planned } = await todaysPlan());
  }
  const type = sessionTypeSchema.safeParse(planned?.type);
  if (!planned || !type.success) {
    return { ok: false, error: "Nothing is planned for today." };
  }
  if (type.data === "follow_along") {
    const video = planned.video_id
      ? await findVideo(supabase, planned.video_id)
      : null;
    // No video chosen ahead (or it was removed): pick one of about the planned length.
    if (!video) {
      redirect(
        `/train/follow-along${filtersQuery({ kind: null, level: null, length: lengthForMinutes(planned.minutes) })}`,
      );
    }
    // Trying a video opens no session: it is logged on Done (logFollowAlong).
    redirect(`/train/follow-along/${video.id}`);
  }
  const routine = planned.routine_id
    ? await getRoutine(supabase, planned.routine_id)
    : null;
  // A planned timer or stopwatch opens as a draft, linked to the plan on Start.
  const draftType = draftTypeSchema.safeParse(type.data);
  if (!routine && draftType.success) {
    redirect(`/train/new/${draftType.data}?planned=${planned.id}`);
  }

  const result = await startSessionFrom(supabase, user.id, {
    type: type.data,
    date: today,
    routineId: routine?.id ?? null,
    plannedSessionId: planned.id,
    exercises: routine ? toStartExercises(routine) : [],
    timed: null,
    lighten:
      planned.lighten_family && planned.lighten_pct
        ? {
            family: planned.lighten_family as Family,
            pct: planned.lighten_pct,
          }
        : null,
  });
  return finishStart(result);
}

/** Starts one of the caller's routines (RLS limits the read to their own). */
export async function startRoutine(routineId: string): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const id = uuidSchema.safeParse(routineId);
  if (!id.success) return { ok: false, error: INVALID };
  const routine = await getRoutine(supabase, id.data);
  if (!routine) return { ok: false, error: INVALID };

  const result = await startSessionFrom(supabase, user.id, {
    type: routine.type,
    date: today,
    routineId: routine.id,
    plannedSessionId: null,
    exercises: toStartExercises(routine),
    timed: null,
    lighten: null,
  });
  return finishStart(result);
}

/**
 * Logs a follow-along on Done: the session is created and finished here, so trying a
 * video and backing out leaves nothing. When today's plan is a follow-along not yet
 * done, this counts as it (only finished sessions mark a day done).
 */
export async function logFollowAlong(
  input: FollowAlongLogInput,
): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const parsed = followAlongLogSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  }
  const { videoId, logged, rpe, notes } = parsed.data;
  const [video, plannedSessionId] = await Promise.all([
    findVideo(supabase, videoId),
    followAlongPlanToday(supabase, today),
  ]);
  if (!video) return { ok: false, error: "That video isn't in the library." };
  // A save whose answer was lost (a dropped signal) and is sent again logs once.
  const { data: justLogged } = await supabase
    .from("workout_sessions")
    .select("id")
    .eq("type", "follow_along")
    .eq("video_id", video.id)
    .eq("date", today)
    .gte("ended_at", new Date(Date.now() - RESEND_WINDOW_MS).toISOString())
    .limit(1);
  if (justLogged && justLogged.length > 0) {
    revalidatePath("/", "layout");
    redirect("/");
  }
  // Played time is capped at the video's length; typed minutes are taken as given.
  const durationSeconds =
    logged.how === "played"
      ? loggedSeconds({
          watchedSeconds: logged.seconds,
          videoSeconds: video.own ? video.seconds + 30 : video.seconds,
        })
      : logged.minutes * 60;

  const started = await startSessionFrom(supabase, user.id, {
    type: "follow_along",
    date: today,
    routineId: null,
    plannedSessionId,
    videoId: video.id,
    exercises: [],
    timed: null,
    lighten: null,
  });
  if (!started.ok) {
    return {
      ok: false,
      error: started.activeSessionId
        ? "Finish or discard your open workout first."
        : SAVE_FAILED,
    };
  }
  const { error } = await supabase
    .from("workout_sessions")
    .update({
      // The database clock set started_at: never end before it.
      ended_at: new Date(
        Math.max(Date.now(), Date.parse(started.startedAt)),
      ).toISOString(),
      duration_seconds: durationSeconds,
      rpe,
      notes: notes || null,
    })
    .eq("id", started.sessionId)
    .is("ended_at", null);
  if (error) {
    await supabase
      .from("workout_sessions")
      .delete()
      .eq("id", started.sessionId);
    return { ok: false, error: SAVE_FAILED };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

/** A second log of the same video within this window is taken as a resend. */
const RESEND_WINDOW_MS = 2 * 60 * 1000;

/** Today's planned follow-along, if no finished session has done it yet. */
async function followAlongPlanToday(
  supabase: Supabase,
  today: IsoDate,
): Promise<string | null> {
  const todaysPlan = () =>
    supabase
      .from("planned_sessions")
      .select("id, type, status, workout_sessions(ended_at)")
      .eq("date", today)
      .maybeSingle();
  let { data: planned } = await todaysPlan();
  if (!planned) {
    // Usually Today or Train already planned the week; only then plan it now.
    await ensurePlan(supabase, today, today);
    ({ data: planned } = await todaysPlan());
  }
  const done = planned?.workout_sessions.some((s) => s.ended_at !== null);
  return planned?.type === "follow_along" &&
    planned.status === "planned" &&
    !done
    ? planned.id
    : null;
}

/** Starts a new session like a finished one: same type, routine, exercises and timer. */
export async function repeatSession(sessionId: string): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const id = uuidSchema.safeParse(sessionId);
  if (!id.success) return { ok: false, error: INVALID };

  const { data: source } = await supabase
    .from("workout_sessions")
    .select(
      "type, routine_id, video_id, rounds, work_seconds, rest_seconds, session_exercises(exercise_id, position, target_sets, target_reps, rest_seconds, exercise:exercises!inner(movement_pattern, equipment), sets(done))",
    )
    .eq("id", id.data)
    .eq("user_id", user.id)
    .not("ended_at", "is", null)
    .maybeSingle();
  const type = sessionTypeSchema.safeParse(source?.type);
  if (!source || !type.success) return { ok: false, error: INVALID };
  // A follow-along opens its video (or the library, for one logged without a video).
  if (type.data === "follow_along") {
    redirect(
      source.video_id
        ? `/train/follow-along/${source.video_id}`
        : "/train/follow-along",
    );
  }

  const exercises = [...source.session_exercises]
    .sort((a, b) => a.position - b.position)
    .map((e) => ({
      exerciseId: e.exercise_id,
      movementPattern: e.exercise.movement_pattern,
      equipment: e.exercise.equipment,
      targetSets: Math.max(
        1,
        e.target_sets ?? e.sets.filter((s) => s.done).length,
      ),
      targetReps: e.target_reps,
      restSeconds: e.rest_seconds,
    }));
  // A timer or stopwatch repeat opens as a draft with the same setup.
  const draftType = draftTypeSchema.safeParse(type.data);
  if (exercises.length === 0 && draftType.success) {
    redirect(`/train/new/${draftType.data}?repeat=${id.data}`);
  }
  const result = await startSessionFrom(supabase, user.id, {
    type: type.data,
    date: today,
    routineId: source.routine_id,
    plannedSessionId: null,
    videoId: source.video_id,
    exercises,
    timed:
      source.rounds !== null &&
      source.work_seconds !== null &&
      source.rest_seconds !== null
        ? {
            rounds: source.rounds,
            workSeconds: source.work_seconds,
            restSeconds: source.rest_seconds,
          }
        : null,
    lighten: null,
  });
  return finishStart(result);
}

function toStartExercises(routine: Routine): StartExercise[] {
  return routine.exercises.map((e) => ({
    exerciseId: e.exerciseId,
    movementPattern: e.movementPattern,
    equipment: e.equipment,
    targetSets: e.targetSets,
    targetReps: e.targetReps,
    restSeconds: e.restSeconds,
  }));
}

function finishStart(result: StartResult): ActionResult {
  if (!result.ok) {
    if (result.activeSessionId) redirect(`/train/${result.activeSessionId}`);
    return { ok: false, error: START_FAILED };
  }
  revalidatePath("/", "layout");
  redirect(`/train/${result.sessionId}`);
}

/** Saves a finished session's exercises as a new routine. */
export async function saveSessionAsRoutine(
  sessionId: string,
  name: string,
): Promise<ActionResult> {
  const { user, supabase } = await context();
  const id = uuidSchema.safeParse(sessionId);
  const routineName = routineNameSchema.safeParse(name);
  if (!id.success) return { ok: false, error: INVALID };
  if (!routineName.success) {
    return { ok: false, error: "Name it (up to 60 characters)." };
  }

  const { data: session } = await supabase
    .from("workout_sessions")
    .select(
      "type, session_exercises(exercise_id, position, target_reps, rest_seconds, sets(reps, done))",
    )
    .eq("id", id.data)
    .eq("user_id", user.id)
    .not("ended_at", "is", null)
    .maybeSingle();
  if (!session) return { ok: false, error: INVALID };
  const drafts = routineFromSession(
    session.session_exercises.map((e) => ({
      exerciseId: e.exercise_id,
      position: e.position,
      targetReps: e.target_reps,
      restSeconds: e.rest_seconds,
      sets: e.sets,
    })),
  ).slice(0, MAX_EXERCISES_PER_SESSION);
  if (drafts.length === 0) {
    return { ok: false, error: "This session has no exercises to save." };
  }

  const { data: routine, error } = await supabase
    .from("routines")
    .insert({ name: routineName.data, type: session.type })
    .select("id")
    .single();
  if (error?.code === "23505") {
    return { ok: false, error: "You already have a routine with that name." };
  }
  if (error || !routine) return { ok: false, error: SAVE_FAILED };

  const { error: exercisesError } = await supabase
    .from("routine_exercises")
    .insert(
      drafts.map((d) => ({
        routine_id: routine.id,
        exercise_id: d.exerciseId,
        position: d.position,
        target_sets: d.targetSets,
        target_reps: d.targetReps,
        rest_seconds: d.restSeconds,
      })),
    );
  if (exercisesError) {
    await supabase.from("routines").delete().eq("id", routine.id);
    return { ok: false, error: SAVE_FAILED };
  }

  revalidatePath("/train", "layout");
  return { ok: true };
}

const MOVE_WINDOW = "Pick today or a day in the last 30 days.";

const dayPlanSchema = z.object({
  id: z.string(),
  type: sessionTypeSchema.nullable(),
  status: z.enum(["planned", "skipped", "moved"]),
});

/**
 * Moves a finished session to another day (the last 30). It counts for that day's plan
 * when the plan is the same type and not done yet; the week's targets follow the date.
 */
export async function moveSession(
  sessionId: string,
  date: string,
): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const id = uuidSchema.safeParse(sessionId);
  const day = isoDateSchema.safeParse(date);
  if (!id.success || !day.success) return { ok: false, error: INVALID };
  if (!isInEditWindow(day.data, today))
    return { ok: false, error: MOVE_WINDOW };

  const { data: session } = await supabase
    .from("workout_sessions")
    .select("type, date")
    .eq("id", id.data)
    .eq("user_id", user.id)
    .not("ended_at", "is", null)
    .maybeSingle();
  const type = sessionTypeSchema.safeParse(session?.type);
  if (!session || !type.success) return { ok: false, error: INVALID };
  if (!isInEditWindow(session.date, today))
    return { ok: false, error: MOVE_WINDOW };
  if (session.date === day.data) return { ok: true };

  const [plans, linked] = await Promise.all([
    supabase
      .from("planned_sessions")
      .select("id, type, status")
      .eq("date", day.data),
    supabase
      .from("workout_sessions")
      .select("planned_session_id")
      .eq("date", day.data)
      .not("planned_session_id", "is", null),
  ]);
  // Without the day's plans the link would be dropped silently: fail instead.
  if (plans.error || linked.error) return { ok: false, error: SAVE_FAILED };
  const plannedSessionId = planToLink({
    sessionType: type.data,
    dayPlans: plans.data.flatMap((row): DayPlan[] => {
      const parsed = dayPlanSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    }),
    linkedPlanIds: new Set(
      linked.data.flatMap((row) =>
        row.planned_session_id ? [row.planned_session_id] : [],
      ),
    ),
  });

  const { data: moved, error } = await supabase
    .from("workout_sessions")
    .update({ date: day.data, planned_session_id: plannedSessionId })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: SAVE_FAILED };
  if (!moved) return { ok: false, error: INVALID };

  revalidatePath("/", "layout");
  return { ok: true };
}

export type OpenDraftResult =
  | { ok: true; sessionId: string; startedAt: string }
  | { ok: false; error: string };

const ANOTHER_OPEN = "Another workout is open. Finish or discard it first.";

/** Today's plan row the draft was opened from, if it is still today's and not done. */
async function plannedForDraft(
  supabase: Supabase,
  userId: string,
  today: IsoDate,
  plannedSessionId: string | null,
  type: string,
): Promise<string | null> {
  if (!plannedSessionId) return null;
  const { data } = await supabase
    .from("planned_sessions")
    .select("id")
    .eq("id", plannedSessionId)
    .eq("user_id", userId)
    .eq("date", today)
    .eq("type", type)
    .eq("status", "planned")
    .maybeSingle();
  return data?.id ?? null;
}

async function openDraft(
  supabase: Supabase,
  userId: string,
  today: IsoDate,
  input: DraftInput,
): Promise<OpenDraftResult> {
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID };
  const draft = parsed.data;
  const result = await startSessionFrom(supabase, userId, {
    type: draft.type,
    date: today,
    routineId: null,
    plannedSessionId: await plannedForDraft(
      supabase,
      userId,
      today,
      draft.plannedSessionId,
      draft.type,
    ),
    // Only the stopwatch types have a link field.
    youtubeUrl:
      SESSION_MODES[draft.type] === "stopwatch"
        ? draft.youtubeUrl || null
        : null,
    exercises: [],
    timed: SESSION_MODES[draft.type] === "timed" ? draft.timed : null,
    lighten: null,
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.activeSessionId ? ANOTHER_OPEN : START_FAILED,
    };
  }
  return { ok: true, sessionId: result.sessionId, startedAt: result.startedAt };
}

/**
 * Start on a draft timer or stopwatch: only now is the session created, with the setup
 * chosen on the screen. Backing out of a draft before this leaves nothing behind.
 */
export async function openDraftSession(
  input: DraftInput,
): Promise<OpenDraftResult> {
  const { user, today, supabase } = await context();
  const result = await openDraft(supabase, user.id, today, input);
  // Today and Train now show the open workout; this page renders it in place. When
  // one is already open (e.g. a resend after a lost response), the refresh shows it.
  revalidatePath("/", "layout");
  return result;
}

/** "Log without timer" on a draft: creates the session and finishes it at once. */
export async function logDraftSession(
  input: DraftManualLogInput,
): Promise<ActionResult> {
  const { user, today, supabase } = await context();
  const parsed = draftManualLogSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  }
  const { draft, durationMinutes, rpe, notes, youtubeUrl } = parsed.data;
  if (draft.type === "youtube" && !youtubeUrl) {
    return { ok: false, error: "Add the YouTube link for this class." };
  }
  // A resend (the first response was lost) must not log the workout twice.
  const { data: justLogged } = await supabase
    .from("workout_sessions")
    .select("id")
    .eq("user_id", user.id)
    .eq("type", draft.type)
    .eq("date", today)
    .eq("duration_seconds", durationMinutes * 60)
    .gte("ended_at", new Date(Date.now() - RESEND_WINDOW_MS).toISOString())
    .limit(1);
  if (justLogged && justLogged.length > 0) {
    revalidatePath("/", "layout");
    redirect("/");
  }

  const opened = await openDraft(supabase, user.id, today, {
    ...draft,
    youtubeUrl,
  });
  if (!opened.ok) return opened;
  const { error } = await supabase
    .from("workout_sessions")
    .update({
      // The database requires ended_at >= started_at (its own clock).
      ended_at: new Date(
        Math.max(Date.now(), Date.parse(opened.startedAt)),
      ).toISOString(),
      duration_seconds: durationMinutes * 60,
      rpe,
      notes: notes || null,
    })
    .eq("id", opened.sessionId)
    .eq("user_id", user.id)
    .is("ended_at", null);
  if (error) {
    // Nothing half-made: the draft stays a draft.
    await supabase
      .from("workout_sessions")
      .delete()
      .eq("id", opened.sessionId)
      .eq("user_id", user.id);
    return { ok: false, error: SAVE_FAILED };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

/**
 * Logs a timer session left open over 12 hours (Today's "not finished" card): the
 * entered minutes from when it started, so it counts for the day it was started.
 */
export async function logUnfinishedSession(
  input: UnfinishedLogInput,
  after: "train" | "today" = "today",
): Promise<ActionResult> {
  const { user, supabase } = await context();
  const then = z.enum(["train", "today"]).catch("today").parse(after);
  const parsed = unfinishedLogSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  }
  const { sessionId, durationMinutes, rpe } = parsed.data;

  const { data: session } = await supabase
    .from("workout_sessions")
    .select("started_at, type, session_exercises(id)")
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .is("ended_at", null)
    .maybeSingle();
  if (!session) {
    return { ok: false, error: "This session has already finished." };
  }
  if (
    SESSION_MODES[session.type as SessionType] === "sets" ||
    session.session_exercises.length > 0
  ) {
    return { ok: false, error: "Log a gym session set by set." };
  }
  const startedAtMs = Date.parse(session.started_at);
  if (!isPastUnfinishedWindow(startedAtMs, Date.now())) {
    return { ok: false, error: "Finish this workout from its screen." };
  }

  const { error } = await supabase
    .from("workout_sessions")
    .update({
      ended_at: new Date(startedAtMs + durationMinutes * 60_000).toISOString(),
      duration_seconds: durationMinutes * 60,
      rpe,
    })
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .is("ended_at", null);
  if (error) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  redirect(then === "today" ? "/" : "/train");
}
