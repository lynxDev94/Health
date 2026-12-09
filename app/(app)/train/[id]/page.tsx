import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { OpenFollowAlong } from "@/components/follow-along/open-follow-along";
import { GymSession } from "@/components/workouts/gym-session";
import { StopwatchSession } from "@/components/workouts/stopwatch-session";
import { TimedSession } from "@/components/workouts/timed-session";
import { requireAppUser } from "@/lib/auth/session";
import { resolveExerciseMedia } from "@/lib/exercises/media";
import { findVideo } from "@/lib/follow-along/queries";
import { videoMinutes } from "@/lib/rules/follow-along/library";
import { createClient } from "@/lib/supabase/server";
import {
  SESSION_LABELS,
  SESSION_MODES,
  TIMED_DEFAULTS,
} from "@/lib/workouts/constants";
import {
  type SessionExerciseRow,
  getHistories,
  getSession,
} from "@/lib/workouts/queries";
import { uuidSchema } from "@/lib/workouts/schema";
import { buildExerciseView } from "@/lib/workouts/view-model";

export const metadata: Metadata = { title: "Workout · Health" };

export default async function WorkoutPage({
  params,
}: PageProps<"/train/[id]">) {
  const { id } = await params;
  const sessionId = uuidSchema.safeParse(id);
  if (!sessionId.success) notFound();

  const user = await requireAppUser();
  const data = await getSession(user.id, sessionId.data);
  if (!data) notFound();
  const { session, exercises } = data;
  // Finished sessions are not editable here; Today and Train show them.
  if (session.ended_at) redirect("/train");

  const title = SESSION_LABELS[session.type];
  // A session with exercises (from a routine or a repeat) is logged set by set,
  // whatever its type; the routine link can be gone if the routine was deleted.
  const mode = exercises.length > 0 ? "sets" : SESSION_MODES[session.type];

  if (mode === "timed") {
    const defaults =
      TIMED_DEFAULTS[session.type as keyof typeof TIMED_DEFAULTS];
    return (
      <TimedSession
        sessionId={session.id}
        title={title}
        startedAt={session.started_at}
        combos={session.type === "boxing"}
        draft={null}
        initial={{
          rounds: session.rounds ?? defaults.rounds,
          workSeconds: session.work_seconds ?? defaults.workSeconds,
          restSeconds: session.rest_seconds ?? defaults.restSeconds,
        }}
      />
    );
  }
  if (mode === "video") {
    // Follow-alongs open no session any more (Done creates it); one left open from
    // before can still be logged or discarded.
    const video = session.video_id
      ? await findVideo(await createClient(), session.video_id)
      : null;
    return (
      <OpenFollowAlong
        sessionId={session.id}
        title={video?.title ?? "Follow-along video"}
        minutes={video ? videoMinutes(video.seconds) : undefined}
      />
    );
  }
  if (mode === "stopwatch") {
    return (
      <StopwatchSession
        sessionId={session.id}
        title={title}
        startedAt={session.started_at}
        youtubeUrl={session.youtube_url}
        linkRequired={session.type === "youtube"}
        draft={null}
      />
    );
  }

  const supabase = await createClient();
  const [histories, media] = await Promise.all([
    getHistories(
      user.id,
      exercises.map((e) => e.exercise.id),
    ),
    // GIFs too: the current exercise shows its animation from lg up (phones load
    // only the thumbnail, see ExerciseThumb).
    resolveExerciseMedia(
      supabase,
      exercises.map((e) => e.exercise),
    ),
  ]);

  const views = exercises.map((e) => ({
    ...buildExerciseView(
      {
        sessionExerciseId: e.id,
        exerciseId: e.exercise.id,
        name: e.exercise.name,
        slug: e.exercise.slug,
        equipment: e.exercise.equipment,
        movementPattern: e.exercise.movement_pattern,
        muscles: [
          ...e.exercise.primary_muscles,
          ...e.exercise.secondary_muscles,
        ],
        note: e.note,
        targetSets: e.target_sets,
        targetReps: e.target_reps,
        storedTargetKg:
          e.target_weight_kg === null ? null : Number(e.target_weight_kg),
        restSeconds: e.rest_seconds,
        sets: e.sets.map((s) => ({
          id: s.id,
          setNumber: s.set_number,
          weightKg: s.weight_kg === null ? null : Number(s.weight_kg),
          reps: s.reps,
          done: s.done,
        })),
      },
      histories.get(e.exercise.id) ?? [],
      session.id,
    ),
    thumbSrc: media.get(e.exercise.id)?.thumbSrc ?? null,
    mediaSrc: media.get(e.exercise.id)?.src ?? null,
    attribution: media.get(e.exercise.id)?.attribution ?? null,
  }));

  return (
    <GymSession
      sessionId={session.id}
      title={title}
      startedAt={session.started_at}
      lastSetAt={lastSetAt(exercises)}
      exercises={views}
    />
  );
}

/** When the newest completed set was added, epoch ms (null when none is done). */
function lastSetAt(exercises: SessionExerciseRow[]): number | null {
  const times = exercises.flatMap((e) =>
    e.sets.filter((s) => s.done).map((s) => Date.parse(s.created_at)),
  );
  return times.length > 0 ? Math.max(...times) : null;
}
