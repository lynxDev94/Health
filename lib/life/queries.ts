import "server-only";

import { cache } from "react";
import { z } from "zod";

import { LIFE_LISTS } from "@/lib/rules/gtd/effective-list";
import type { FocusTask } from "@/lib/rules/gtd/focus";
import { createClient } from "@/lib/supabase/server";

export type LifeTask = FocusTask & {
  title: string;
  projectName: string | null;
  /** tag names, without the "@" */
  tags: string[];
};

const taskRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  list: z.enum(LIFE_LISTS),
  starred: z.boolean(),
  top3_rank: z.number().int().nullable(),
  top3_date: z.string().nullable(),
  due_date: z.string().nullable(),
  show_from: z.string().nullable(),
  created_at: z.string(),
  project: z.object({ name: z.string() }).nullable(),
  tags: z.array(z.object({ tag: z.object({ name: z.string() }).nullable() })),
});

const OPEN_TASK_COLUMNS =
  "id, title, list, starred, top3_rank, top3_date, due_date, show_from, created_at, project:life_projects(name), tags:life_task_tags(tag:life_tags(name))";

function toLifeTask(row: z.infer<typeof taskRowSchema>): LifeTask {
  return {
    id: row.id,
    title: row.title,
    list: row.list,
    starred: row.starred,
    top3Rank: row.top3_rank,
    top3Date: row.top3_date,
    dueDate: row.due_date,
    showFrom: row.show_from,
    createdAt: row.created_at,
    projectName: row.project?.name ?? null,
    tags: row.tags
      .flatMap(({ tag }) => (tag ? [tag.name] : []))
      .sort((a, b) => a.localeCompare(b)),
  };
}

/**
 * The user's open tasks (not done, not deleted), with project and tag names. One query
 * per request: Today's Focus card, the space menu and Focus share it.
 */
export const getOpenLifeTasks = cache(
  async (userId: string): Promise<LifeTask[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("life_tasks")
      .select(OPEN_TASK_COLUMNS)
      .eq("user_id", userId)
      .is("completed_at", null)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at");
    if (error) throw new Error("Could not load tasks.");
    return z.array(taskRowSchema).parse(data).map(toLifeTask);
  },
);
