"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { TAG_NAME_MAX } from "@/lib/life/constants";
import { createClient } from "@/lib/supabase/server";

export type TagResult =
  | { ok: true; tag: { id: string; name: string } }
  | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const UNIQUE_VIOLATION = "23505";

/** "@home", "home " and "Home" are the same tag: stored as "home"-as-typed, no "@". */
const tagNameSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^@+/, ""))
  .pipe(
    z
      .string()
      .min(1, "Type a tag name.")
      .max(TAG_NAME_MAX, `Keep it under ${TAG_NAME_MAX} characters.`)
      // "*" is PostgREST's LIKE wildcard: it would break the duplicate lookup below.
      .regex(/^[^\s@,*]+$/, "One word, without spaces, @, * or commas."),
  );

/** New tag (from the task sheet's tag picker); an existing name returns that tag. */
export async function createTag(name: string): Promise<TagResult> {
  const user = await requireAppUser();
  const parsed = tagNameSchema.safeParse(name);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_tags")
    .insert({ name: parsed.data })
    .select("id, name")
    .single();
  if (error?.code === UNIQUE_VIOLATION) {
    const { data: existing } = await supabase
      .from("life_tags")
      .select("id, name")
      .eq("user_id", user.id)
      .ilike(
        "name",
        parsed.data.replace(/[\\%_]/g, (c) => `\\${c}`),
      )
      .maybeSingle();
    if (existing) return { ok: true, tag: existing };
  }
  if (error || !data) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true, tag: data };
}

export async function renameTag(
  tagId: string,
  name: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(tagId);
  const parsed = tagNameSchema.safeParse(name);
  if (!id.success) return { ok: false, error: "Invalid request." };
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("life_tags")
    .update({ name: parsed.data })
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error?.code === UNIQUE_VIOLATION)
    return { ok: false, error: "You already have a tag with that name." };
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

/** Removes the tag from every task and note. */
export async function deleteTag(
  tagId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(tagId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("life_tags")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

/** The user's tags, for the capture sheet's tag picker (it lives in the layout). */
export async function listTags(): Promise<{ id: string; name: string }[]> {
  const user = await requireAppUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_tags")
    .select("id, name")
    .eq("user_id", user.id)
    .order("name")
    .limit(200);
  return error ? [] : data;
}
