"use server";

import { revalidatePath } from "next/cache";

import { requireAppUser } from "@/lib/auth/session";
import { addDays } from "@/lib/dates/iso-date-math";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { ensurePlan } from "@/lib/planning/ensure";
import {
  type MissedLogInput,
  missedLogSchema,
  uuidSchema,
} from "@/lib/planning/schema";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const GONE = "That day has already been handled.";
/** Sessions can be logged up to a week back (the database's limit). */
const LOG_DAYS_BACK = 7;

async function context() {
  const user = await requireAppUser();
  return { today: todayInZone(user.timezone), supabase: await createClient() };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** A missed day still waiting for an answer: before today, planned training. */
async function missedRow(supabase: Supabase, id: string, today: string) {
  const { data } = await supabase
    .from("planned_sessions")
    .select("id, date, type, title, routine_id, minutes")
    .eq("id", id)
    .lt("date", today)
    .eq("status", "planned")
    .not("type", "is", null)
    .maybeSingle();
  return data;
}

/** Today takes the missed session; the missed day shows "Moved to today". */
export async function moveMissedToToday(
  plannedId: string,
): Promise<ActionResult> {
  const { today, supabase } = await context();
  const id = uuidSchema.safeParse(plannedId);
  if (!id.success) return { ok: false, error: GONE };
  const missed = await missedRow(supabase, id.data, today);
  if (!missed) return { ok: false, error: GONE };

  await ensurePlan(supabase, today, today);
  const { data: todayRow } = await supabase
    .from("planned_sessions")
    .select("id, type, title, routine_id, minutes")
    .eq("date", today)
    .maybeSingle();
  if (!todayRow) return { ok: false, error: SAVE_FAILED };
  const { count } = await supabase
    .from("workout_sessions")
    .select("id", { count: "exact", head: true })
    .eq("planned_session_id", todayRow.id);
  if (count !== 0) {
    return { ok: false, error: "Today's planned session has already started." };
  }

  const { error } = await supabase
    .from("planned_sessions")
    .update({
      type: missed.type,
      title: missed.title,
      routine_id: missed.routine_id,
      minutes: missed.minutes,
      source: "moved",
      status: "planned",
      swapped_from: {
        type: todayRow.type,
        title: todayRow.title,
        routine_id: todayRow.routine_id,
        minutes: todayRow.minutes,
      },
      lighten_family: null,
      lighten_pct: null,
    })
    .eq("id", todayRow.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  const { error: missedError } = await supabase
    .from("planned_sessions")
    .update({
      status: "moved",
      missed_handled_at: new Date().toISOString(),
      swapped_from: { moved_to: today },
    })
    .eq("id", missed.id);
  if (missedError) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function skipMissed(plannedId: string): Promise<ActionResult> {
  return answerMissed(plannedId, "skipped");
}

/** Closes the prompt without changing the day. */
export async function dismissMissed(plannedId: string): Promise<ActionResult> {
  return answerMissed(plannedId, null);
}

async function answerMissed(
  plannedId: string,
  status: "skipped" | null,
): Promise<ActionResult> {
  const { today, supabase } = await context();
  const id = uuidSchema.safeParse(plannedId);
  if (!id.success) return { ok: false, error: GONE };
  const { error } = await supabase
    .from("planned_sessions")
    .update({
      missed_handled_at: new Date().toISOString(),
      ...(status ? { status } : {}),
    })
    .eq("id", id.data)
    .lt("date", today)
    .eq("status", "planned");
  if (error) return { ok: false, error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** "I did it": logs a finished session on the missed day, linked to the plan. */
export async function logMissed(input: MissedLogInput): Promise<ActionResult> {
  const { today, supabase } = await context();
  const parsed = missedLogSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Check the minutes and RPE." };
  }
  const { plannedId, durationMinutes, rpe } = parsed.data;
  const missed = await missedRow(supabase, plannedId, today);
  if (!missed?.type) return { ok: false, error: GONE };
  if (missed.date < addDays(today, -LOG_DAYS_BACK)) {
    return { ok: false, error: "Sessions can be logged up to a week back." };
  }

  const { data: session, error } = await supabase
    .from("workout_sessions")
    .insert({
      type: missed.type,
      date: missed.date,
      routine_id: missed.routine_id,
      planned_session_id: missed.id,
    })
    .select("id")
    .single();
  if (error?.code === "23505") {
    return { ok: false, error: "Finish or discard your open workout first." };
  }
  if (error || !session) return { ok: false, error: SAVE_FAILED };

  const { error: finishError } = await supabase
    .from("workout_sessions")
    .update({
      ended_at: new Date().toISOString(),
      duration_seconds: durationMinutes * 60,
      rpe,
    })
    .eq("id", session.id);
  if (finishError) {
    await supabase.from("workout_sessions").delete().eq("id", session.id);
    return { ok: false, error: SAVE_FAILED };
  }

  await supabase
    .from("planned_sessions")
    .update({ missed_handled_at: new Date().toISOString() })
    .eq("id", missed.id);

  revalidatePath("/", "layout");
  return { ok: true };
}
