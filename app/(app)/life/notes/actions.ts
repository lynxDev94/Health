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
  body: z.string().max(NOTE_BODY_MAX - TASK_TITLE_MAX - 2),
  projectId: z.uuid().nullable(),
  tagIds: z.array(z.uuid()).max(20),
});

/** Inbox processing's "Note · not a task": the item becomes a note and the task goes. */
export async function convertTaskToNote(
  taskId: string,
  input: {
    title: string;
    body: string;
    projectId: string | null;
    tagIds: string[];
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(taskId);
  const parsed = convertSchema.safeParse(input);
  if (!id.success || !parsed.success)
    return { ok: false, error: "Check the item and try again." };
  const supabase = await createClient();

  // Soft-delete the task first: a retry after a failure can't make a second note, and a
  // task that is already gone makes none. Purged with the other deletes after a day.
  const { data: removed, error: deleteError } = await supabase
    .from("life_tasks")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (deleteError) return { ok: false, error: SAVE_FAILED };
  if (removed.length === 0)
    return { ok: false, error: "That item is already gone." };

  const note = noteFromTask(parsed.data.title, parsed.data.body);
  const { data, error } = await supabase
    .from("life_notes")
    .insert({ ...note, project_id: parsed.data.projectId })
    .select("id")
    .single();
  if (error) {
    await supabase
      .from("life_tasks")
      .update({ deleted_at: null })
      .eq("id", id.data)
      .eq("user_id", user.id);
    return { ok: false, error: SAVE_FAILED };
  }
  // The note exists; a failed tag link only loses tags, like captureTask.
  await setTagLinks(
    supabase,
    { table: "life_note_tags", column: "note_id" },
    user.id,
    data.id,
    parsed.data.tagIds,
  );
  refresh();
  return { ok: true };
}
