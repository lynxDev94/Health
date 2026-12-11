import "server-only";

import { cache } from "react";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import { type MissedCandidate, missedDay } from "@/lib/rules/planning/missed";
import { createClient } from "@/lib/supabase/server";
import type { SessionType } from "@/lib/workouts/constants";

import { ensurePlan } from "./ensure";
import { freshRead, getTemplate } from "./queries";
import { planLabel, sessionName } from "./view-model";
import { loadWeek } from "./week";

/** This week's plan for Today's header and card (one load per request). */
export const getTodayWeek = cache(async (today: IsoDate) =>
  loadWeek(await createClient(), today, today),
);

/**
 * True when the week has nothing planned because the active program's template has no
 * training day yet (onboarding sets targets, not the template). Today then asks the
 * user to set up their week instead of showing "0 of 0".
 */
export const getWeekNeedsSetup = cache(async (today: IsoDate) => {
  const week = await getTodayWeek(today);
  if (week.progress.total > 0) return false;
  const template = await getTemplate(await createClient(), week.programId);
  return !template.some((day) => day.type !== null);
});

/**
 * What "Move to today" does to today's plan:
 * - "simple": today is a rest day, the missed session just takes it;
 * - "displace": today's own session moves to the next free (rest) day, within two weeks;
 * - "replace": no free day, so today's session would be replaced (the user chooses);
 * - null: today is already trained or already holds a moved session, so no move.
 */
export type MoveOption =
  | { kind: "simple" }
  | {
      kind: "displace";
      todayName: string;
      toId: string;
      toDate: IsoDate;
      nextWeek: boolean;
    }
  | { kind: "replace"; todayName: string }
  | null;

export type MissedPrompt = {
  id: string;
  date: IsoDate;
  type: SessionType;
  label: string;
  /** the session's short name, e.g. "Push A" */
  name: string;
  minutes: number | null;
  move: MoveOption;
};

/** The one missed day Today asks about, if any. */
export async function getMissedPrompt(
  today: IsoDate,
): Promise<MissedPrompt | null> {
  const supabase = await createClient();
  const yesterday = addDays(today, -1);
  const weekStart = startOfIsoWeek(today);
  const from = weekStart < yesterday ? weekStart : yesterday;

  const [planned, finished] = await Promise.all([
    supabase
      .from("planned_sessions")
      .select(
        "id, date, type, title, minutes, note, status, missed_handled_at, routine:routines(name)",
      )
      .gte("date", from)
      .lte("date", yesterday)
      .eq("status", "planned")
      .is("missed_handled_at", null)
      .not("type", "is", null),
    supabase
      .from("workout_sessions")
      .select("date, planned_session_id")
      .not("ended_at", "is", null)
      .gte("date", from),
  ]);
  if (planned.error || finished.error) return null;

  const rows = planned.data ?? [];
  const candidates: MissedCandidate[] = rows.map((row) => ({
    id: row.id,
    date: row.date,
    type: row.type as SessionType | null,
    status: "planned",
    missedHandledAt: row.missed_handled_at,
  }));
  const missed = missedDay({
    planned: candidates,
    finished: (finished.data ?? []).map((f) => ({
      date: f.date,
      plannedSessionId: f.planned_session_id,
    })),
    today,
  });
  const row = missed ? rows.find((r) => r.id === missed.id) : null;
  if (!missed?.type || !row) return null;
  const routine = row.routine as { name: string } | null;
  const routineName = routine?.name ?? null;
  return {
    id: missed.id,
    date: missed.date,
    type: missed.type,
    label: planLabel({
      type: missed.type,
      title: row.title,
      routineName,
      minutes: row.minutes,
      note: row.note,
    }),
    name: sessionName({ type: missed.type, title: row.title, routineName }),
    minutes: row.minutes,
    move: await moveOption(supabase, today),
  };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Mirrors the checks in the move_missed_to_today function. */
async function moveOption(
  supabase: Supabase,
  today: IsoDate,
): Promise<MoveOption> {
  await ensurePlan(supabase, today, today);
  const [todayRow, trainedToday] = await Promise.all([
    supabase
      .from("planned_sessions")
      .select("type, title, source, routine:routines(name)")
      .eq("date", today)
      .abortSignal(freshRead())
      .maybeSingle(),
    supabase
      .from("workout_sessions")
      .select("id", { count: "exact", head: true })
      .eq("date", today),
  ]);
  const plan = todayRow.data;
  if (!plan || plan.source === "moved" || trainedToday.count !== 0) return null;
  if (plan.type === null) return { kind: "simple" };

  const todayName = sessionName({
    type: plan.type as SessionType,
    title: plan.title,
    routineName: (plan.routine as { name: string } | null)?.name ?? null,
  });
  // Next week's days may not be planned yet.
  const nextWeekStart = addDays(startOfIsoWeek(today), 7);
  await ensurePlan(supabase, nextWeekStart, today);
  const { data: free } = await supabase
    .from("planned_sessions")
    .select("id, date")
    .gt("date", today)
    .lte("date", addDays(today, 13))
    .eq("status", "planned")
    .is("type", null)
    .order("date")
    .limit(1)
    .abortSignal(freshRead())
    .maybeSingle();
  if (!free) return { kind: "replace", todayName };
  return {
    kind: "displace",
    todayName,
    toId: free.id,
    toDate: free.date,
    nextWeek: free.date >= nextWeekStart,
  };
}
