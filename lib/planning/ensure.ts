import "server-only";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import { plannedRowsForWeek } from "@/lib/rules/planning/plan-from-template";
import type { createClient } from "@/lib/supabase/server";

import { DEFAULT_PROGRAM_NAME } from "./constants";
import { freshRead, getTemplate } from "./queries";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * The active program's id. The first time, creates "My plan" with the default targets
 * and an empty template (all rest days). If no program is active, the oldest becomes it.
 */
export async function ensureProgram(supabase: Supabase): Promise<string> {
  const { data: programs, error } = await supabase
    .from("programs")
    .select("id, is_active")
    .order("created_at")
    // Read again after a parallel request created the program (the 23505 retry below).
    .abortSignal(freshRead());
  if (error) throw new Error("Could not load programs.");

  const active = programs?.find((p) => p.is_active);
  if (active) return active.id;
  const oldest = programs?.[0];
  if (oldest) {
    const { error: rpcError } = await supabase.rpc("set_active_program", {
      p_program_id: oldest.id,
    });
    if (rpcError) throw new Error("Could not activate a program.");
    return oldest.id;
  }

  const { data: created, error: insertError } = await supabase
    .from("programs")
    .insert({ name: DEFAULT_PROGRAM_NAME, is_active: true })
    .select("id")
    .single();
  if (insertError?.code === "23505") {
    // A parallel request created it first.
    return ensureProgram(supabase);
  }
  if (insertError || !created) throw new Error("Could not create a program.");
  const { error: targetsError } = await supabase
    .from("weekly_targets")
    .insert({ program_id: created.id });
  if (targetsError) throw new Error("Could not create the weekly targets.");
  return created.id;
}

/**
 * Inserts the planned days a week is missing, from the active program's template. Never
 * touches existing rows or days before today. Safe to call on every page view: a
 * parallel insert of the same day is ignored by the (user_id, date) unique key.
 */
export async function ensurePlan(
  supabase: Supabase,
  date: IsoDate,
  today: IsoDate,
  programId?: string,
): Promise<void> {
  const weekStart = startOfIsoWeek(date);
  const weekEnd = addDays(weekStart, 6);
  if (weekEnd < today) return;

  const { data: existing, error: existingError } = await supabase
    .from("planned_sessions")
    .select("date")
    .gte("date", weekStart)
    .lte("date", weekEnd)
    .abortSignal(freshRead());
  if (existingError) throw new Error("Could not load the plan.");
  const existingDates = new Set((existing ?? []).map((r) => r.date));
  const missing = plannedRowsForWeek({
    template: [],
    weekStart,
    existingDates,
    today,
  });
  if (missing.length === 0) return;

  const activeId = programId ?? (await ensureProgram(supabase));
  const template = await getTemplate(supabase, activeId);
  const rows = plannedRowsForWeek({
    template,
    weekStart,
    existingDates,
    today,
  });

  const { error } = await supabase.from("planned_sessions").upsert(
    rows.map((row) => ({
      date: row.date,
      program_id: activeId,
      type: row.type,
      title: row.title,
      routine_id: row.routineId,
      video_id: row.videoId,
      minutes: row.minutes,
      note: row.note,
      source: "template",
    })),
    { onConflict: "user_id,date", ignoreDuplicates: true },
  );
  if (error) throw new Error("Could not plan the week.");
}

/**
 * After the template changes or another program becomes active: drops the generated
 * rows from tomorrow on, and today's too unless a workout session started today or is
 * linked to it. Past days and days edited, swapped or moved by hand stay. Then plans
 * the current week again.
 */
export async function regenerateFromToday(
  supabase: Supabase,
  today: IsoDate,
): Promise<void> {
  const { error } = await supabase
    .from("planned_sessions")
    .delete()
    .eq("source", "template")
    .gt("date", today);
  if (error) throw new Error("Could not update the plan.");

  const { data: todayRow } = await supabase
    .from("planned_sessions")
    .select("id, source")
    .eq("date", today)
    .maybeSingle();
  if (todayRow?.source === "template") {
    // Kept if a session is linked to it or any session started today.
    const sessions = () =>
      supabase
        .from("workout_sessions")
        .select("id", { count: "exact", head: true });
    const [linked, startedToday] = await Promise.all([
      sessions().eq("planned_session_id", todayRow.id),
      sessions().eq("date", today),
    ]);
    const count =
      linked.count === null || startedToday.count === null
        ? null
        : linked.count + startedToday.count;
    if (count === 0) {
      const { error: deleteError } = await supabase
        .from("planned_sessions")
        .delete()
        .eq("id", todayRow.id)
        .eq("source", "template");
      if (deleteError) throw new Error("Could not update the plan.");
    }
  }
  await ensurePlan(supabase, today, today);
}
