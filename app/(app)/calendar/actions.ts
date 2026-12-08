"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAppUser } from "@/lib/auth/session";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { MAX_PROGRAMS } from "@/lib/planning/constants";
import { regenerateFromToday } from "@/lib/planning/ensure";
import {
  type SwapInput,
  type TargetsInput,
  type TemplateInput,
  programNameSchema,
  swapInputSchema,
  targetsSchema,
  templateSchema,
  uuidSchema,
} from "@/lib/planning/schema";
import { SWAP_PROBLEMS, evaluateSwap } from "@/lib/planning/swap";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const INVALID = "Invalid request.";

async function context() {
  const user = await requireAppUser();
  return { today: todayInZone(user.timezone), supabase: await createClient() };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function isActiveProgram(supabase: Supabase, programId: string) {
  const { data } = await supabase
    .from("programs")
    .select("is_active")
    .eq("id", programId)
    .maybeSingle();
  return data?.is_active === true;
}

export async function saveTargets(input: TargetsInput): Promise<ActionResult> {
  const { supabase } = await context();
  const parsed = targetsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID };
  const { programId, ...t } = parsed.data;
  const values = {
    strength_sessions: t.strength,
    conditioning_sessions: t.conditioning,
    mobility_sessions: t.mobility,
    load_target: t.load,
    push_target: t.push,
    pull_target: t.pull,
    squat_target: t.squat,
    hinge_target: t.hinge,
  };

  const { data: updated, error } = await supabase
    .from("weekly_targets")
    .update(values)
    .eq("program_id", programId)
    .select("program_id");
  if (error) return { ok: false, error: SAVE_FAILED };
  if (!updated?.length) {
    // The trigger refuses a program that isn't the caller's.
    const { error: insertError } = await supabase
      .from("weekly_targets")
      .insert({ program_id: programId, ...values });
    if (insertError) return { ok: false, error: SAVE_FAILED };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveTemplate(
  input: TemplateInput,
): Promise<ActionResult> {
  const { today, supabase } = await context();
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID };
  const { programId, days } = parsed.data;

  const { data: existing, error: loadError } = await supabase
    .from("weekly_template_days")
    .select("weekday")
    .eq("program_id", programId);
  if (loadError) return { ok: false, error: SAVE_FAILED };
  const existingDays = new Set((existing ?? []).map((row) => row.weekday));

  const values = (day: (typeof days)[number]) => ({
    type: day.type,
    title: day.type ? day.title : null,
    routine_id: day.type ? day.routineId : null,
    minutes: day.type ? day.minutes : null,
    note: day.note,
  });
  // The key columns can't be updated, so no upsert: update existing days, insert the rest.
  const updates = days
    .filter((day) => existingDays.has(day.weekday))
    .map((day) =>
      supabase
        .from("weekly_template_days")
        .update(values(day))
        .eq("program_id", programId)
        .eq("weekday", day.weekday),
    );
  const inserts = days
    .filter((day) => !existingDays.has(day.weekday))
    .map((day) => ({
      program_id: programId,
      weekday: day.weekday,
      ...values(day),
    }));
  const results = await Promise.all([
    ...updates,
    ...(inserts.length
      ? [supabase.from("weekly_template_days").insert(inserts)]
      : []),
  ]);
  if (results.some((r) => r.error)) return { ok: false, error: SAVE_FAILED };

  if (await isActiveProgram(supabase, programId)) {
    await regenerateFromToday(supabase, today);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** A unique-name clash (23505) reads better than "couldn't save". */
function nameError(error: { code?: string }): string {
  return error.code === "23505"
    ? "You already have a program with that name."
    : error.code === "23514"
      ? `Up to ${MAX_PROGRAMS} programs.`
      : SAVE_FAILED;
}

export async function createProgram(name: string): Promise<ActionResult> {
  const { supabase } = await context();
  const parsed = programNameSchema.safeParse(name);
  if (!parsed.success)
    return { ok: false, error: "Name it (up to 60 characters)." };

  const { data, error } = await supabase
    .from("programs")
    .insert({ name: parsed.data })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: nameError(error ?? {}) };
  await supabase.from("weekly_targets").insert({ program_id: data.id });

  revalidatePath("/calendar", "layout");
  redirect(`/calendar/template?program=${data.id}`);
}

export async function renameProgram(
  programId: string,
  name: string,
): Promise<ActionResult> {
  const { supabase } = await context();
  const id = uuidSchema.safeParse(programId);
  const parsed = programNameSchema.safeParse(name);
  if (!id.success || !parsed.success) {
    return { ok: false, error: "Name it (up to 60 characters)." };
  }
  const { error } = await supabase
    .from("programs")
    .update({ name: parsed.data })
    .eq("id", id.data);
  if (error) return { ok: false, error: nameError(error) };
  revalidatePath("/calendar", "layout");
  return { ok: true };
}

/** Copies a program's targets and template under a new name (not active). */
export async function duplicateProgram(
  programId: string,
  name: string,
): Promise<ActionResult> {
  const { supabase } = await context();
  const id = uuidSchema.safeParse(programId);
  const parsed = programNameSchema.safeParse(name);
  if (!id.success || !parsed.success) {
    return { ok: false, error: "Name it (up to 60 characters)." };
  }

  const [targets, template] = await Promise.all([
    supabase
      .from("weekly_targets")
      .select(
        "strength_sessions, conditioning_sessions, mobility_sessions, load_target, push_target, pull_target, squat_target, hinge_target",
      )
      .eq("program_id", id.data)
      .maybeSingle(),
    supabase
      .from("weekly_template_days")
      .select("weekday, type, title, routine_id, minutes, note")
      .eq("program_id", id.data),
  ]);
  if (targets.error || template.error) return { ok: false, error: SAVE_FAILED };

  const { data: copy, error } = await supabase
    .from("programs")
    .insert({ name: parsed.data })
    .select("id")
    .single();
  if (error || !copy) return { ok: false, error: nameError(error ?? {}) };

  const results = await Promise.all([
    supabase
      .from("weekly_targets")
      .insert({ program_id: copy.id, ...(targets.data ?? {}) }),
    template.data?.length
      ? supabase
          .from("weekly_template_days")
          .insert(template.data.map((day) => ({ ...day, program_id: copy.id })))
      : Promise.resolve({ error: null }),
  ]);
  if (results.some((r) => r.error)) {
    await supabase.from("programs").delete().eq("id", copy.id);
    return { ok: false, error: SAVE_FAILED };
  }

  revalidatePath("/calendar", "layout");
  redirect(`/calendar/template?program=${copy.id}`);
}

/** Deletes a program that isn't the active one (its targets and template go with it). */
export async function deleteProgram(programId: string): Promise<ActionResult> {
  const { supabase } = await context();
  const id = uuidSchema.safeParse(programId);
  if (!id.success) return { ok: false, error: INVALID };

  const { data, error } = await supabase
    .from("programs")
    .delete()
    .eq("id", id.data)
    .eq("is_active", false)
    .select("id");
  if (error) return { ok: false, error: SAVE_FAILED };
  if (!data?.length) {
    return {
      ok: false,
      error: "Make another program active before deleting this one.",
    };
  }
  revalidatePath("/calendar", "layout");
  redirect("/calendar/template");
}

/**
 * Makes a program the active one and replans from today: generated days from tomorrow
 * (and today, if no session is linked) follow the new template; past days and days
 * changed by hand stay.
 */
export async function setActiveProgram(
  programId: string,
): Promise<ActionResult> {
  const { today, supabase } = await context();
  const id = uuidSchema.safeParse(programId);
  if (!id.success) return { ok: false, error: INVALID };

  const { error } = await supabase.rpc("set_active_program", {
    p_program_id: id.data,
  });
  if (error) return { ok: false, error: SAVE_FAILED };
  await regenerateFromToday(supabase, today);

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Saves a day swap. The verdict is computed again here from the database: the client
 * only says what to swap to, never what the rules decided.
 */
export async function applySwap(input: SwapInput): Promise<ActionResult> {
  const { today, supabase } = await context();
  const parsed = swapInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID };
  const { withChange, ...swapInput } = parsed.data;

  const evaluated = await evaluateSwap(supabase, swapInput, today);
  if (!evaluated.ok)
    return { ok: false, error: SWAP_PROBLEMS[evaluated.problem] };
  const { day, target, moveTo, result } = evaluated.swap;

  const snapshot = (row: typeof day) => ({
    type: row.type,
    title: row.title,
    routine_id: row.routineId,
    minutes: row.minutes,
  });
  const { error } = await supabase
    .from("planned_sessions")
    .update({
      type: target.type,
      title: target.title,
      routine_id: target.routineId,
      minutes: target.minutes,
      source: "swapped",
      // Keep the original plan across repeated swaps of the same day.
      swapped_from:
        day.source === "swapped" && day.swappedFrom ? undefined : snapshot(day),
      swap_reason: swapInput.reason,
      lighten_family: null,
      lighten_pct: null,
    })
    .eq("id", day.id);
  if (error) return { ok: false, error: SAVE_FAILED };

  if (moveTo) {
    const { error: moveError } = await supabase
      .from("planned_sessions")
      .update({
        type: day.type,
        title: day.title,
        routine_id: day.routineId,
        minutes: day.minutes,
        source: "moved",
        swapped_from: snapshot(moveTo),
        lighten_family: null,
        lighten_pct: null,
      })
      .eq("id", moveTo.id);
    if (moveError) return { ok: false, error: SAVE_FAILED };
  }

  if (withChange && result.verdict === "ok_with_change") {
    const updates = await Promise.all(
      result.changes.map((change) =>
        supabase
          .from("planned_sessions")
          .update({
            lighten_family: change.family,
            lighten_pct: change.intensityPct,
          })
          .eq("id", change.plannedSessionId),
      ),
    );
    if (updates.some((u) => u.error)) return { ok: false, error: SAVE_FAILED };
  }

  revalidatePath("/", "layout");
  redirect(`/calendar?week=${evaluated.swap.week.weekStart}`);
}
