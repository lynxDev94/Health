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
    .select("id, date, type, title, routine_id, video_id, minutes")
    .eq("id", id)
    .lt("date", today)
    .eq("status", "planned")
    .not("type", "is", null)
    .maybeSingle();
  return data;
}

/** What happens to today's own planned session when a missed one takes its place. */
export type TodayPlanChoice =
  { kind: "move"; to: string } | { kind: "replace" };

/**
 * Today takes the missed session; the missed day shows "Moved to today". If today had
 * its own session, it moves to the chosen free day or is replaced, as the user chose.
 */
export async function moveMissedToToday(
  plannedId: string,
  todayPlan: TodayPlanChoice | null = null,
): Promise<ActionResult> {
  const { today, supabase } = await context();
  const id = uuidSchema.safeParse(plannedId);
  if (!id.success) return { ok: false, error: GONE };

  let displaceTo: string | undefined;
  if (todayPlan?.kind === "move") {
    const to = uuidSchema.safeParse(todayPlan.to);
    if (!to.success) return { ok: false, error: GONE };
    displaceTo = to.data;
  }

  await ensurePlan(supabase, today, today);
  // One transaction; refused when today already holds a moved session or a workout,
  // or has its own session and the user didn't say what happens to it.
  const { error } = await supabase.rpc("move_missed_to_today", {
    p_missed_id: id.data,
    p_today: today,
    p_displace_to: displaceTo,
    p_replace: todayPlan?.kind === "replace",
  });
  if (error?.code === "P0002") return { ok: false, error: GONE };
  if (error?.code === "55006") {
    return { ok: false, error: "Choose what happens to today's session." };
  }
  if (error?.code === "55000") {
    return {
      ok: false,
      error: "Today is already taken. Skip it or log it instead.",
    };
  }
  if (error) return { ok: false, error: SAVE_FAILED };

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
      video_id: missed.video_id,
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

  // The link already marks the day as done; this only stops the prompt asking again.
  const { error: handledError } = await supabase
    .from("planned_sessions")
    .update({ missed_handled_at: new Date().toISOString() })
    .eq("id", missed.id);
  if (handledError) console.error("Marking a missed day answered failed");

  revalidatePath("/", "layout");
  return { ok: true };
}
