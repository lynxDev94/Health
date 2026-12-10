"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { isoDateSchema } from "@/lib/dates/iso-date";
import {
  PROJECT_NAME_MAX,
  PROJECT_NOTES_MAX,
  PROJECT_STATUSES,
} from "@/lib/life/constants";
import { createClient } from "@/lib/supabase/server";

export type ProjectFormState = {
  error?: string;
  fieldErrors?: Partial<Record<"name" | "notes" | "targetDate", string>>;
  /** what was sent, to re-fill the form after an error (React resets it) */
  values?: Record<"name" | "notes" | "status" | "targetDate", string>;
};

function sentValues(formData: FormData): ProjectFormState["values"] {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  return {
    name: text("name"),
    notes: text("notes"),
    status: text("status"),
    targetDate: text("targetDate"),
  };
}

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

const notesSchema = z
  .string()
  .trim()
  .max(PROJECT_NOTES_MAX, `Keep it under ${PROJECT_NOTES_MAX} characters.`)
  .transform((value) => (value === "" ? null : value));

const projectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give the project a name.")
    .max(PROJECT_NAME_MAX, `Keep it under ${PROJECT_NAME_MAX} characters.`),
  notes: notesSchema,
  status: z.enum(PROJECT_STATUSES),
  targetDate: z
    .union([z.literal(""), isoDateSchema])
    .transform((value) => (value === "" ? null : value)),
});

function projectFromForm(formData: FormData) {
  return projectSchema.safeParse({
    name: formData.get("name") ?? "",
    notes: formData.get("notes") ?? "",
    status: formData.get("status") ?? "active",
    targetDate: formData.get("targetDate") ?? "",
  });
}

function fieldErrors(error: z.ZodError): ProjectFormState["fieldErrors"] {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "name");
    errors[key] ??= issue.message;
  }
  return errors;
}

/** New project, then its page. */
export async function createProject(
  _previous: ProjectFormState,
  formData: FormData,
): Promise<ProjectFormState> {
  await requireAppUser();
  const parsed = projectFromForm(formData);
  if (!parsed.success)
    return {
      fieldErrors: fieldErrors(parsed.error),
      values: sentValues(formData),
    };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_projects")
    .insert({
      name: parsed.data.name,
      notes: parsed.data.notes,
      status: parsed.data.status,
      target_date: parsed.data.targetDate,
    })
    .select("id")
    .single();
  if (error) return { error: SAVE_FAILED, values: sentValues(formData) };
  // Lists, Focus and Back's kept pages show the change too.
  revalidatePath("/", "layout");
  redirect(`/life/projects/${data.id}`);
}

/** Rename, status and aim date (Project options); notes are edited on the project page. */
export async function updateProject(
  projectId: string,
  _previous: ProjectFormState,
  formData: FormData,
): Promise<ProjectFormState> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(projectId);
  if (!id.success) return { error: "Invalid request." };
  const parsed = projectFromForm(formData);
  if (!parsed.success)
    return {
      fieldErrors: fieldErrors(parsed.error),
      values: sentValues(formData),
    };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_projects")
    .update({
      name: parsed.data.name,
      // The options form has no notes field: keep the saved ones.
      ...(formData.has("notes") ? { notes: parsed.data.notes } : {}),
      status: parsed.data.status,
      target_date: parsed.data.targetDate,
    })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (error || data.length === 0)
    return { error: SAVE_FAILED, values: sentValues(formData) };
  // Lists, Focus and Back's kept pages show the change too.
  revalidatePath("/", "layout");
  redirect(`/life/projects/${id.data}`);
}

type ActionResult = { ok: true } | { ok: false; error: string };

/** The project page's notes (Markdown), saved in place. */
export async function saveProjectNotes(
  projectId: string,
  notes: string,
): Promise<ActionResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(projectId);
  const parsed = notesSchema.safeParse(notes);
  if (!id.success) return { ok: false, error: "Invalid request." };
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_projects")
    .update({ notes: parsed.data })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("id");
  if (error || data.length === 0) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

/**
 * Deletes a project with Undo (restoreProject). Its tasks are deleted too, or kept
 * without a project (open Inbox, Next and Scheduled ones go to Next). Its notes keep the
 * link until the project is purged a day later; then they have no project. Redirects to
 * Projects (replacing the options page, now gone), which offers the Undo.
 */
export async function deleteProject(
  projectId: string,
  deleteTasks: boolean,
): Promise<ActionResult> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(projectId);
  if (!id.success || typeof deleteTasks !== "boolean")
    return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("life_delete_project", {
    p_project_id: id.data,
    p_delete_tasks: deleteTasks,
  });
  if (error || !data) return { ok: false, error: SAVE_FAILED };

  // Purge earlier deletes (past their Undo) after the response; a failure changes nothing.
  after(async () => {
    await supabase
      .from("life_projects")
      .delete()
      .eq("user_id", user.id)
      .lt("deleted_at", new Date(Date.now() - PURGE_AFTER_MS).toISOString());
  });

  // Lists, Focus and Back's kept pages show the change too.
  revalidatePath("/", "layout");
  redirect(`/life/projects?deleted=${id.data}`, RedirectType.replace);
}

const PURGE_AFTER_MS = 24 * 60 * 60 * 1000;

/** Undo for deleteProject: the project, and its tasks as they were. */
export async function restoreProject(projectId: string): Promise<ActionResult> {
  await requireAppUser();
  const id = z.uuid().safeParse(projectId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("life_restore_project", {
    p_project_id: id.data,
  });
  if (error || !data) return { ok: false, error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true };
}
