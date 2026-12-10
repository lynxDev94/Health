"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import {
  NOTE_BODY_MAX,
  NOTE_TITLE_MAX,
  TASK_TITLE_MAX,
} from "@/lib/life/constants";
import { noteFromTask } from "@/lib/life/note-from-task";
import { setTagLinks } from "@/lib/life/tag-links";
import { createClient } from "@/lib/supabase/server";

export type NoteFormState = {
  error?: string;
  fieldErrors?: Partial<Record<"title" | "body", string>>;
  /** what was sent, to re-fill the form after an error (React resets it) */
  values?: { title: string; body: string; projectId: string; tagIds: string[] };
};

function sentValues(formData: FormData): NoteFormState["values"] {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  return {
    title: text("title"),
    body: text("body"),
    projectId: text("projectId"),
    tagIds: formData
      .getAll("tagIds")
      .filter((value): value is string => typeof value === "string"),
  };
}

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

const noteSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the note a title.")
    .max(NOTE_TITLE_MAX, `Keep it under ${NOTE_TITLE_MAX} characters.`),
  body: z
    .string()
    .max(NOTE_BODY_MAX, `Keep it under ${NOTE_BODY_MAX} characters.`),
  projectId: z
    .union([z.literal(""), z.uuid()])
    .transform((value) => (value === "" ? null : value)),
  tagIds: z.array(z.uuid()).max(20),
});

function noteFromForm(formData: FormData) {
  return noteSchema.safeParse({
    title: formData.get("title") ?? "",
    body: formData.get("body") ?? "",
    projectId: formData.get("projectId") ?? "",
    tagIds: formData.getAll("tagIds"),
  });
}

function fieldErrors(error: z.ZodError): NoteFormState["fieldErrors"] {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "title");
    errors[key] ??= issue.message;
  }
  return errors;
}

/**
 * Creates (noteId null) or updates a note, then shows it. `noteId` is bound on the
 * server component, never read from the form.
 */
export async function saveNote(
  noteId: string | null,
  _previous: NoteFormState,
  formData: FormData,
): Promise<NoteFormState> {
  const user = await requireAppUser();
  if (noteId !== null && !z.uuid().safeParse(noteId).success)
    return { error: "Invalid request." };
  const parsed = noteFromForm(formData);
  if (!parsed.success)
    return {
      fieldErrors: fieldErrors(parsed.error),
      values: sentValues(formData),
    };
  const supabase = await createClient();
  const fields = {
    title: parsed.data.title,
    body: parsed.data.body,
    project_id: parsed.data.projectId,
  };
  const { data, error } =
    noteId === null
      ? await supabase.from("life_notes").insert(fields).select("id").single()
      : await supabase
          .from("life_notes")
          .update(fields)
          .eq("id", noteId)
          .eq("user_id", user.id)
          .is("deleted_at", null)
          .select("id")
          .single();
  if (error || !data)
    return { error: SAVE_FAILED, values: sentValues(formData) };

  const { error: tagError } = await setTagLinks(
    supabase,
    { table: "life_note_tags", column: "note_id" },
    user.id,
    data.id,
    parsed.data.tagIds,
  );
  if (tagError) {
    if (noteId !== null)
      return { error: SAVE_FAILED, values: sentValues(formData) };
    // The note exists now: go on editing it, so Save again can't make a second one.
    revalidatePath("/", "layout");
    redirect(`/life/notes/${data.id}/edit`);
  }
  // Lists, Focus and Back's kept pages show the change too.
  revalidatePath("/", "layout");
  redirect(`/life/notes/${data.id}`);
}

/** Deletes a note with Undo (restoreNote); notes deleted over a day ago go for good. */
export async function deleteNote(
  noteId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(noteId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("life_notes")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };
  // Purge earlier deletes (past their Undo) after the response; a failure changes nothing.
  after(async () => {
    await supabase
      .from("life_notes")
      .delete()
      .eq("user_id", user.id)
      .lt("deleted_at", new Date(Date.now() - 86_400_000).toISOString());
  });
  // No refresh: the caller leaves the deleted note's page for Notes.
  return { ok: true };
}

export async function restoreNote(
  noteId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(noteId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("life_notes")
    .update({ deleted_at: null })
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

const convertSchema = z.object({
  // A task title may be longer than a note title (200 vs 120): the full text goes
  // into the body instead, see noteFromTask.
  title: z.string().trim().min(1).max(TASK_TITLE_MAX),
  // Over-long bodies are cut by noteFromTask, never refused.
  body: z.string().max(NOTE_BODY_MAX),
  projectId: z.uuid().nullable(),
  tagIds: z.array(z.uuid()).max(20),
});

/**
 * "Convert to note" (task sheet) and inbox processing's "Note · not a task": a note
 * from the task's title, notes and checklist, with its project and tags; the task is
 * soft-deleted in the same transaction (life_convert_task_to_note). Undo:
 * undoConvertToNote with the returned note id.
 */
export async function convertTaskToNote(
  taskId: string,
  input: {
    title: string;
    body: string;
    projectId: string | null;
    tagIds: string[];
  },
): Promise<{ ok: true; noteId: string } | { ok: false; error: string }> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(taskId);
  const parsed = convertSchema.safeParse(input);
  if (!id.success || !parsed.success)
    return { ok: false, error: "Check the item and try again." };
  const supabase = await createClient();

  // The checklist as saved (the sheet saves each tick at once). RLS keeps it to the
  // user's own task; an empty result is no checklist.
  const { data: checklist, error: checklistError } = await supabase
    .from("life_task_checklist")
    .select("text, done")
    .eq("task_id", id.data)
    .eq("user_id", user.id)
    .order("position");
  if (checklistError) return { ok: false, error: SAVE_FAILED };

  const note = noteFromTask(parsed.data.title, parsed.data.body, checklist);
  const { data, error } = await supabase.rpc("life_convert_task_to_note", {
    p_task_id: id.data,
    p_title: note.title,
    p_body: note.body,
    // No project is null: the function takes it; generated RPC types never allow null.
    p_project_id: parsed.data.projectId as string,
    p_tag_ids: parsed.data.tagIds,
  });
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "That task is already gone." };
  if (error || !data) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true, noteId: data };
}

/**
 * Undo for convertTaskToNote (life_undo_convert_to_note, one transaction): the same task
 * row comes back (star, top 3 pick, dates, position, checklist) and the note is
 * soft-deleted. Only the note made from that task, within 15 minutes.
 */
export async function undoConvertToNote(
  taskId: string,
  noteId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAppUser();
  const ids = z.tuple([z.uuid(), z.uuid()]).safeParse([taskId, noteId]);
  if (!ids.success) return { ok: false, error: "Invalid request." };
  const [task, note] = ids.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("life_undo_convert_to_note", {
    p_task_id: task,
    p_note_id: note,
  });
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "That note or task is already gone." };
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

const NO_DATA_FOUND = "P0002";
