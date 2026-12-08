"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAppUser } from "@/lib/auth/session";
import {
  routineExerciseSchema,
  routineNameSchema,
  sessionTypeSchema,
  uuidSchema,
} from "@/lib/planning/schema";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_TARGET_SETS,
  MAX_EXERCISES_PER_SESSION,
  type SessionType,
} from "@/lib/workouts/constants";
import { exerciseIdSchema } from "@/lib/workouts/schema";

export type ActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const INVALID = "Invalid request.";
const NAME_TAKEN = "You already have a routine with that name.";
const NAME_INVALID = "Name it (up to 60 characters).";
const DEFAULT_ROUTINE_REPS = 8;
/** Free slot while two exercises trade places (positions are unique per routine). */
const PARKING_POSITION = 99;

async function context() {
  await requireAppUser();
  return createClient();
}

export async function createRoutine(
  name: string,
  type: SessionType,
): Promise<ActionResult> {
  const supabase = await context();
  const routineName = routineNameSchema.safeParse(name);
  const routineType = sessionTypeSchema.safeParse(type);
  if (!routineName.success || !routineType.success) {
    return { ok: false, error: NAME_INVALID };
  }
  const { data, error } = await supabase
    .from("routines")
    .insert({ name: routineName.data, type: routineType.data })
    .select("id")
    .single();
  if (error?.code === "23505") return { ok: false, error: NAME_TAKEN };
  if (error || !data) return { ok: false, error: SAVE_FAILED };
  revalidatePath("/train", "layout");
  redirect(`/train/routines/${data.id}`);
}

export async function updateRoutine(
  routineId: string,
  name: string,
  type: SessionType,
): Promise<ActionResult> {
  const supabase = await context();
  const id = uuidSchema.safeParse(routineId);
  const routineName = routineNameSchema.safeParse(name);
  const routineType = sessionTypeSchema.safeParse(type);
  if (!id.success || !routineType.success) return { ok: false, error: INVALID };
  if (!routineName.success) return { ok: false, error: NAME_INVALID };
  const { error } = await supabase
    .from("routines")
    .update({ name: routineName.data, type: routineType.data })
    .eq("id", id.data);
  if (error?.code === "23505") return { ok: false, error: NAME_TAKEN };
  if (error) return { ok: false, error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Plans and sessions that used it keep their days; only the link is cleared. */
export async function deleteRoutine(routineId: string): Promise<ActionResult> {
  const supabase = await context();
  const id = uuidSchema.safeParse(routineId);
  if (!id.success) return { ok: false, error: INVALID };
  const { error } = await supabase.from("routines").delete().eq("id", id.data);
  if (error) return { ok: false, error: SAVE_FAILED };
  revalidatePath("/", "layout");
  redirect("/train/routines");
}

export async function addRoutineExercise(
  routineId: string,
  exerciseId: string,
): Promise<ActionResult> {
  const supabase = await context();
  const id = uuidSchema.safeParse(routineId);
  const exercise = exerciseIdSchema.safeParse(exerciseId);
  if (!id.success || !exercise.success) return { ok: false, error: INVALID };

  const { data: last } = await supabase
    .from("routine_exercises")
    .select("position")
    .eq("routine_id", id.data)
    .order("position", { ascending: false })
    .limit(1);
  const position = (last?.[0]?.position ?? -1) + 1;
  if (position >= MAX_EXERCISES_PER_SESSION) {
    return {
      ok: false,
      error: `Up to ${MAX_EXERCISES_PER_SESSION} exercises per routine.`,
    };
  }
  // The trigger refuses a routine that isn't the caller's.
  const { error } = await supabase.from("routine_exercises").insert({
    routine_id: id.data,
    exercise_id: exercise.data,
    position,
    target_sets: DEFAULT_TARGET_SETS,
    target_reps: DEFAULT_ROUTINE_REPS,
  });
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

export async function updateRoutineExercise(input: {
  id: string;
  targetSets: number;
  targetReps: number;
  restSeconds: number | null;
}): Promise<ActionResult> {
  const supabase = await context();
  const parsed = routineExerciseSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "Check the sets, reps and rest." };
  const { error } = await supabase
    .from("routine_exercises")
    .update({
      target_sets: parsed.data.targetSets,
      target_reps: parsed.data.targetReps,
      rest_seconds: parsed.data.restSeconds,
    })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

export async function removeRoutineExercise(id: string): Promise<ActionResult> {
  const supabase = await context();
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: INVALID };
  const { error } = await supabase
    .from("routine_exercises")
    .delete()
    .eq("id", parsed.data);
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

/** Swaps an exercise with its neighbour above or below. */
export async function moveRoutineExercise(
  id: string,
  direction: "up" | "down",
): Promise<ActionResult> {
  const supabase = await context();
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success || (direction !== "up" && direction !== "down")) {
    return { ok: false, error: INVALID };
  }
  const { data: row } = await supabase
    .from("routine_exercises")
    .select("routine_id, position")
    .eq("id", parsed.data)
    .maybeSingle();
  if (!row) return { ok: false, error: INVALID };

  const neighbour = supabase
    .from("routine_exercises")
    .select("id, position")
    .eq("routine_id", row.routine_id);
  const { data: other } = await (
    direction === "up"
      ? neighbour
          .lt("position", row.position)
          .order("position", { ascending: false })
      : neighbour.gt("position", row.position).order("position")
  )
    .limit(1)
    .maybeSingle();
  if (!other) return { ok: true };

  // Three steps through a free slot: each request is its own transaction.
  const steps = [
    { id: parsed.data, position: PARKING_POSITION },
    { id: other.id, position: row.position },
    { id: parsed.data, position: other.position },
  ];
  for (const step of steps) {
    const { error } = await supabase
      .from("routine_exercises")
      .update({ position: step.position })
      .eq("id", step.id);
    if (error) return { ok: false, error: SAVE_FAILED };
  }
  refresh();
  return { ok: true };
}
