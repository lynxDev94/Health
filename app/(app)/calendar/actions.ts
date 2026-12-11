"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import { knownVideoIds } from "@/lib/follow-along/queries";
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
import { activateOnSave } from "@/lib/rules/planning/activate-on-save";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const INVALID = "Invalid request.";

async function context() {
  const user = await requireAppUser();
  return {
    userId: user.id,
    today: userToday(user),
    supabase: await createClient(),
  };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function isActiveProgram(
  supabase: Supabase,
  userId: string,
  programId: string,
) {
  const { data } = await supabase
    .from("programs")
    .select("is_active")
    .eq("user_id", userId)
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
  const { userId, today, supabase } = await context();
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID };
  const { programId, days } = parsed.data;

  // A planned video must be one the user can play: from the library or their own.
  const videoIds = days.flatMap((d) =>
    d.type === "follow_along" && d.videoId ? [d.videoId] : [],
  );
  const known = await knownVideoIds(supabase, videoIds);
  if (videoIds.some((id) => !known.has(id))) {
    return { ok: false, error: "That video isn't in your library any more." };
  }

  const { data: existing, error: loadError } = await supabase
    .from("weekly_template_days")
    .select("weekday")
    .eq("program_id", programId);
  if (loadError) return { ok: false, error: SAVE_FAILED };
  const existingDays = new Set((existing ?? []).map((row) => row.weekday));

  const values = (day: (typeof days)[number]) => ({
    type: day.type,
    title: day.type ? day.title : null,
    routine_id: day.type && day.type !== "follow_along" ? day.routineId : null,
    video_id: day.type === "follow_along" ? day.videoId : null,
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

  const isActive = await isActiveProgram(supabase, userId, programId);
  let activate = false;
  if (!isActive) {
    const others = await othersHaveTraining(supabase, userId, programId);
    activate = activateOnSave({
      savedDays: days.map((day) => day.type),
      othersHaveTraining: others,
    });
  }
  if (activate) {
    // The template is saved either way; a failed switch leaves the "Make it active" hint.
    const { error } = await supabase.rpc("set_active_program", {
      p_program_id: programId,
    });
    if (error) console.error("Activating the first program failed", error);
    else await replanQuietly(supabase, today);
  } else if (isActive) {
    await replanQuietly(supabase, today);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * For every program but this one: whether its template has a training day. If that
 * can't be read, answers as if one had (so nothing is switched on a guess).
 */
async function othersHaveTraining(
  supabase: Supabase,
  userId: string,
  programId: string,
): Promise<boolean[]> {
  const [programs, training] = await Promise.all([
    supabase
      .from("programs")
      .select("id")
      .eq("user_id", userId)
      .neq("id", programId),
    supabase
      .from("weekly_template_days")
      .select("program_id")
      .eq("user_id", userId)
      .neq("program_id", programId)
      .not("type", "is", null),
  ]);
  if (programs.error || training.error) return [true];
  const withTraining = new Set(training.data.map((row) => row.program_id));
  return programs.data.map((program) => withTraining.has(program.id));
}

/**
 * Replans from today after a saved change. The change itself is already saved, so a
 * failure here isn't reported as one: the calendar fills any missing days on its next
 * view.
 */
async function replanQuietly(supabase: Supabase, today: IsoDate) {
  try {
    await regenerateFromToday(supabase, today);
  } catch (error) {
    console.error(
      "Replanning after a template or program change failed",
      error,
    );
  }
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
  const { error: targetsError } = await supabase
    .from("weekly_targets")
    .insert({ program_id: data.id });
  if (targetsError) {
    await supabase.from("programs").delete().eq("id", data.id);
    return { ok: false, error: SAVE_FAILED };
  }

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
      .select("weekday, type, title, routine_id, video_id, minutes, note")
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
  await replanQuietly(supabase, today);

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
  // The user agreed to a specific change; if the week moved on since, say so.
  if (withChange && result.verdict !== "ok_with_change") {
    return {
      ok: false,
      error: "The plan changed since you checked. Check the swap again.",
    };
  }

  const lighten = withChange
    ? result.changes.map((change) => ({
        id: change.plannedSessionId,
        family: change.family,
        pct: change.intensityPct,
      }))
    : [];
  // One transaction: the swap, the move and the lightened days land together.
  const { error } = await supabase.rpc("apply_swap", {
    p_day_id: day.id,
    p_type: target.type ?? undefined,
    p_title: target.title ?? undefined,
    p_routine_id: target.routineId ?? undefined,
    p_minutes: target.minutes ?? undefined,
    p_reason: swapInput.reason ?? undefined,
    p_move_to_id: moveTo?.id,
    p_lighten: lighten.length > 0 ? lighten : undefined,
  });
  if (error) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/", "layout");
  redirect(`/calendar?week=${evaluated.swap.week.weekStart}`);
}
