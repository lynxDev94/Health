"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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

const projectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give the project a name.")
    .max(PROJECT_NAME_MAX, `Keep it under ${PROJECT_NAME_MAX} characters.`),
  notes: z
    .string()
    .trim()
    .max(PROJECT_NOTES_MAX, `Keep it under ${PROJECT_NOTES_MAX} characters.`)
    .transform((value) => (value === "" ? null : value)),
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

/** Edit name, notes, status and aim date (Project options). */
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
  const { error } = await supabase
    .from("life_projects")
    .update({
      name: parsed.data.name,
      notes: parsed.data.notes,
      status: parsed.data.status,
      target_date: parsed.data.targetDate,
    })
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { error: SAVE_FAILED, values: sentValues(formData) };
  // Lists, Focus and Back's kept pages show the change too.
  revalidatePath("/", "layout");
  redirect(`/life/projects/${id.data}`);
}

/** Deletes a project; its tasks and notes stay, without a project. */
export async function deleteProject(
  projectId: string,
): Promise<{ ok: false; error: string } | never> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(projectId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("life_projects")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };
  // Lists, Focus and Back's kept pages show the change too.
  revalidatePath("/", "layout");
  redirect("/life/projects");
}
