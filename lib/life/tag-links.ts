import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

type LinkTable =
  | { table: "life_task_tags"; column: "task_id" }
  | { table: "life_note_tags"; column: "note_id" };

/**
 * Makes a task's or note's tags exactly `tagIds`: removes the others, adds the missing.
 * The composite foreign keys refuse another user's tag, whatever the client sends.
 */
export async function setTagLinks(
  supabase: SupabaseClient<Database>,
  link: LinkTable,
  userId: string,
  ownerId: string,
  tagIds: readonly string[],
): Promise<{ error: unknown }> {
  const unique = [...new Set(tagIds)];
  const remove =
    link.table === "life_task_tags"
      ? supabase
          .from("life_task_tags")
          .delete()
          .eq("user_id", userId)
          .eq("task_id", ownerId)
      : supabase
          .from("life_note_tags")
          .delete()
          .eq("user_id", userId)
          .eq("note_id", ownerId);
  const { error: deleteError } =
    unique.length > 0
      ? await remove.not("tag_id", "in", `(${unique.join(",")})`)
      : await remove;
  if (deleteError) return { error: deleteError };
  if (unique.length === 0) return { error: null };

  const { error } =
    link.table === "life_task_tags"
      ? await supabase.from("life_task_tags").upsert(
          unique.map((tagId) => ({ task_id: ownerId, tag_id: tagId })),
          { onConflict: "task_id,tag_id", ignoreDuplicates: true },
        )
      : await supabase.from("life_note_tags").upsert(
          unique.map((tagId) => ({ note_id: ownerId, tag_id: tagId })),
          { onConflict: "note_id,tag_id", ignoreDuplicates: true },
        );
  return { error };
}
