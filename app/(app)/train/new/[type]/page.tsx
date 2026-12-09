import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { StopwatchSession } from "@/components/workouts/stopwatch-session";
import { TimedSession } from "@/components/workouts/timed-session";
import type { SessionDraft } from "@/components/workouts/use-draft-session";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import { createClient } from "@/lib/supabase/server";
import {
  SESSION_LABELS,
  SESSION_MODES,
  TIMED_DEFAULTS,
  type TimedDefaults,
} from "@/lib/workouts/constants";
import { getOpenSession } from "@/lib/workouts/open-session";
import {
  type DraftType,
  draftTypeSchema,
  uuidSchema,
} from "@/lib/workouts/schema";

export const metadata: Metadata = { title: "Workout · Health" };

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * A timer or stopwatch session before Start: nothing is saved until Start (or Log
 * without timer), so backing out leaves nothing. Once Start has created the session,
 * this page renders that session in the same screen, so the running timer carries on.
 */
export default async function DraftSessionPage({
  params,
  searchParams,
}: PageProps<"/train/new/[type]">) {
  const parsed = draftTypeSchema.safeParse((await params).type);
  if (!parsed.success) notFound();
  const type = parsed.data;

  const user = await requireAppUser();
  const query = await searchParams;
  const supabase = await createClient();
  // The plan and repeat lookups are cheap: run them alongside, used only for a draft.
  const [open, planned, source] = await Promise.all([
    getOpenSession(user.id),
    plannedToday(supabase, user.id, userToday(user), query.planned, type),
    repeatSource(supabase, user.id, query.repeat, type),
  ]);
  if (open) {
    const active = open.session;
    // Left open over 12 hours: Today offers to log or discard it.
    if (open.unfinished) redirect("/");
    // One open session per user. Just started from this screen: show it here, in the
    // same component, so the running timer carries on.
    if (
      active.type === type &&
      !(await hasExercises(supabase, user.id, active.id))
    ) {
      return (
        <Screen
          type={type}
          sessionId={active.id}
          startedAt={active.started_at}
          timed={timedOf(active) ?? defaultTimed(type)}
          youtubeUrl={active.youtube_url}
          draft={null}
        />
      );
    }
    redirect(`/train/${active.id}`);
  }

  return (
    <Screen
      type={type}
      sessionId={null}
      startedAt={null}
      timed={(source && timedOf(source)) ?? defaultTimed(type)}
      youtubeUrl={source?.youtube_url ?? null}
      draft={{ type, plannedSessionId: planned }}
    />
  );
}

function Screen({
  type,
  sessionId,
  startedAt,
  timed,
  youtubeUrl,
  draft,
}: {
  type: DraftType;
  sessionId: string | null;
  startedAt: string | null;
  timed: TimedDefaults | null;
  youtubeUrl: string | null;
  draft: SessionDraft | null;
}) {
  const title = SESSION_LABELS[type];
  if (SESSION_MODES[type] === "timed" && timed) {
    return (
      <TimedSession
        sessionId={sessionId}
        title={title}
        startedAt={startedAt}
        combos={type === "boxing"}
        initial={timed}
        draft={draft}
      />
    );
  }
  return (
    <StopwatchSession
      sessionId={sessionId}
      title={title}
      startedAt={startedAt}
      youtubeUrl={youtubeUrl}
      linkRequired={type === "youtube"}
      draft={draft}
    />
  );
}

function defaultTimed(type: DraftType): TimedDefaults | null {
  return type in TIMED_DEFAULTS
    ? TIMED_DEFAULTS[type as keyof typeof TIMED_DEFAULTS]
    : null;
}

function timedOf(row: {
  rounds: number | null;
  work_seconds: number | null;
  rest_seconds: number | null;
}): TimedDefaults | null {
  return row.rounds !== null &&
    row.work_seconds !== null &&
    row.rest_seconds !== null
    ? {
        rounds: row.rounds,
        workSeconds: row.work_seconds,
        restSeconds: row.rest_seconds,
      }
    : null;
}

/** A session with exercises (from a routine) is logged set by set, not here. */
async function hasExercises(
  supabase: Supabase,
  userId: string,
  sessionId: string,
): Promise<boolean> {
  const { count } = await supabase
    .from("session_exercises")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("session_id", sessionId);
  return (count ?? 0) > 0;
}

/** `?planned=`: today's plan row of this type, still to do (else not linked). */
async function plannedToday(
  supabase: Supabase,
  userId: string,
  today: IsoDate,
  value: string | string[] | undefined,
  type: DraftType,
): Promise<string | null> {
  const id = uuidSchema.safeParse(value);
  if (!id.success) return null;
  const { data } = await supabase
    .from("planned_sessions")
    .select("id")
    .eq("id", id.data)
    .eq("user_id", userId)
    .eq("date", today)
    .eq("type", type)
    .eq("status", "planned")
    .maybeSingle();
  return data?.id ?? null;
}

/** `?repeat=`: a finished session of this type whose setup the draft starts from. */
async function repeatSource(
  supabase: Supabase,
  userId: string,
  value: string | string[] | undefined,
  type: DraftType,
) {
  const id = uuidSchema.safeParse(value);
  if (!id.success) return null;
  const { data } = await supabase
    .from("workout_sessions")
    .select("rounds, work_seconds, rest_seconds, youtube_url")
    .eq("id", id.data)
    .eq("user_id", userId)
    .eq("type", type)
    .not("ended_at", "is", null)
    .maybeSingle();
  return data;
}
