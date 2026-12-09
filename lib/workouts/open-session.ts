import "server-only";

import {
  isPastUnfinishedWindow,
  openSessionFate,
  unfinishedPrefillMinutes,
} from "@/lib/rules/workouts/unfinished-session";
import { createClient } from "@/lib/supabase/server";

import { SESSION_MODES } from "./constants";
import { type SessionRow, getActiveSession } from "./queries";

export type OpenSession = {
  session: SessionRow;
  /** a timer session left open over 12 hours: Today and Train offer to log or discard it */
  unfinished: { prefillMinutes: number } | null;
};

/**
 * The user's open session, after the 12-hour cleanup: a gym session with no set done is
 * deleted (it was never used); an old timer session is flagged, never deleted silently.
 * Reads the clock, so call it from dynamic (per-request) server code.
 */
export async function getOpenSession(
  userId: string,
): Promise<OpenSession | null> {
  const session = await getActiveSession(userId);
  if (!session) return null;
  const startedAtMs = Date.parse(session.started_at);
  const nowMs = Date.now();
  // The common case: a session opened recently needs no more queries.
  if (!isPastUnfinishedWindow(startedAtMs, nowMs)) {
    return { session, unfinished: null };
  }

  const supabase = await createClient();
  const { data: exercises, error } = await supabase
    .from("session_exercises")
    .select("sets(done)")
    .eq("user_id", userId)
    .eq("session_id", session.id);
  if (error) return { session, unfinished: null };

  const fate = openSessionFate({
    startedAtMs,
    nowMs,
    loggedBySets:
      SESSION_MODES[session.type] === "sets" || exercises.length > 0,
    doneSets: exercises.flatMap((e) => e.sets).filter((s) => s.done).length,
  });
  if (fate === "keep") return { session, unfinished: null };
  if (fate === "discard") {
    const { error: deleteError } = await supabase
      .from("workout_sessions")
      .delete()
      .eq("id", session.id)
      .eq("user_id", userId)
      .is("ended_at", null);
    return deleteError ? { session, unfinished: null } : null;
  }

  const { data: planned } = session.planned_session_id
    ? await supabase
        .from("planned_sessions")
        .select("minutes")
        .eq("id", session.planned_session_id)
        .eq("user_id", userId)
        .maybeSingle()
    : { data: null };
  return {
    session,
    unfinished: {
      prefillMinutes: unfinishedPrefillMinutes({
        plannedMinutes: planned?.minutes ?? null,
        timed:
          session.rounds !== null &&
          session.work_seconds !== null &&
          session.rest_seconds !== null
            ? {
                rounds: session.rounds,
                workSeconds: session.work_seconds,
                restSeconds: session.rest_seconds,
              }
            : null,
      }),
    },
  };
}
