import "server-only";

import { cache } from "react";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import { type MissedCandidate, missedDay } from "@/lib/rules/planning/missed";
import { createClient } from "@/lib/supabase/server";
import type { SessionType } from "@/lib/workouts/constants";

import { getRoutine } from "./queries";
import { planLabel } from "./view-model";
import { loadWeek } from "./week";

/** This week's plan for Today's header and card (one load per request). */
export const getTodayWeek = cache(async (today: IsoDate) =>
  loadWeek(await createClient(), today, today),
);

export const getTodayRoutine = cache(async (routineId: string) =>
  getRoutine(await createClient(), routineId),
);

export type MissedPrompt = {
  id: string;
  date: IsoDate;
  type: SessionType;
  label: string;
  minutes: number | null;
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
  return {
    id: missed.id,
    date: missed.date,
    type: missed.type,
    label: planLabel({
      type: missed.type,
      title: row.title,
      routineName: routine?.name ?? null,
      minutes: row.minutes,
      note: row.note,
    }),
    minutes: row.minutes,
  };
}
