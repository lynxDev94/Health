import "server-only";

import { cache } from "react";
import { z } from "zod";

import type { IsoDate } from "@/lib/dates/iso-date";
import { LIFE_LISTS } from "@/lib/rules/gtd/effective-list";
import type { FocusTask } from "@/lib/rules/gtd/focus";
import { type RepeatRule, repeatRuleOf } from "@/lib/rules/gtd/recurrence";
import { isReviewStep, type ReviewStep } from "@/lib/rules/gtd/review-steps";
import { createClient } from "@/lib/supabase/server";

import { PROJECT_STATUSES, type ProjectStatus } from "./constants";
import { areaColorSchema } from "./area-schemas";
import type { AreaColor } from "./areas";
import { likePattern } from "./search-pattern";

export type LifeTag = { id: string; name: string };

export type LifeTask = FocusTask & {
  title: string;
  notes: string | null;
  projectId: string | null;
  projectName: string | null;
  /** null without a project (or when it was deleted) */
  projectStatus: ProjectStatus | null;
  /** tag names, without the "@", sorted */
  tags: string[];
  tagIds: string[];
  waitingFor: string | null;
  followUpDate: IsoDate | null;
  completedAt: string | null;
  /** when it went into Waiting (set by the database) */
  waitingSince: string | null;
  /** "shortcut" for items captured with Siri */
  source: "app" | "shortcut";
  /** null when it doesn't repeat */
  repeat: RepeatRule | null;
  /** checklist items in order */
  checklist: ChecklistItem[];
  /** the Money bill this open task pays (ticking it asks "How much?") */
  billId: string | null;
};

export type ChecklistItem = { id: string; text: string; done: boolean };

/** A linked project's name; a deleted project (still restorable) counts as none. */
const projectNameSchema = z
  .object({ name: z.string(), deleted_at: z.string().nullable() })
  .nullable()
  .transform((project) =>
    project && project.deleted_at === null ? { name: project.name } : null,
  );

/** A task's project: name and status (Someday and Done keep its tasks out of Next). */
const taskProjectSchema = z
  .object({
    name: z.string(),
    status: z.enum(PROJECT_STATUSES),
    deleted_at: z.string().nullable(),
  })
  .nullable()
  .transform((project) =>
    project && project.deleted_at === null
      ? { name: project.name, status: project.status }
      : null,
  );

const taskRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  notes: z.string().nullable(),
  list: z.enum(LIFE_LISTS),
  starred: z.boolean(),
  top3_rank: z.number().int().nullable(),
  top3_date: z.string().nullable(),
  due_date: z.string().nullable(),
  show_from: z.string().nullable(),
  waiting_for: z.string().nullable(),
  follow_up_date: z.string().nullable(),
  completed_at: z.string().nullable(),
  waiting_since: z.string().nullable(),
  source: z.enum(["app", "shortcut"]).catch("app"),
  repeat_kind: z
    .enum(["daily", "weekly", "monthly", "after_completion"])
    .nullable(),
  repeat_weekdays: z.array(z.number().int()).nullable(),
  repeat_month_day: z.number().int().nullable(),
  repeat_every_days: z.number().int().nullable(),
  created_at: z.string(),
  project_id: z.string().nullable(),
  project: taskProjectSchema,
  tags: z.array(
    z.object({
      tag: z.object({ id: z.string(), name: z.string() }).nullable(),
    }),
  ),
  checklist: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      done: z.boolean(),
      position: z.number().int(),
    }),
  ),
});

const TASK_COLUMNS =
  "id, title, notes, list, starred, top3_rank, top3_date, due_date, show_from, waiting_for, follow_up_date, completed_at, waiting_since, source, repeat_kind, repeat_weekdays, repeat_month_day, repeat_every_days, created_at, project_id, project:life_projects(name, status, deleted_at), tags:life_task_tags(tag:life_tags(id, name)), checklist:life_task_checklist(id, text, done, position)";

function toLifeTask(row: z.infer<typeof taskRowSchema>): LifeTask {
  const tags = row.tags
    .flatMap(({ tag }) => (tag ? [tag] : []))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    list: row.list,
    starred: row.starred,
    top3Rank: row.top3_rank,
    top3Date: row.top3_date,
    dueDate: row.due_date,
    showFrom: row.show_from,
    waitingFor: row.waiting_for,
    followUpDate: row.follow_up_date,
    completedAt: row.completed_at,
    waitingSince: row.waiting_since,
    source: row.source,
    repeat: repeatRuleOf({
      repeatKind: row.repeat_kind,
      repeatWeekdays: row.repeat_weekdays,
      repeatMonthDay: row.repeat_month_day,
      repeatEveryDays: row.repeat_every_days,
    }),
    createdAt: row.created_at,
    projectId: row.project_id,
    projectName: row.project?.name ?? null,
    projectStatus: row.project?.status ?? null,
    tags: tags.map((tag) => tag.name),
    tagIds: tags.map((tag) => tag.id),
    checklist: row.checklist
      .toSorted((a, b) => a.position - b.position)
      .map(({ id, text, done }) => ({ id, text, done })),
    billId: null,
  };
}

function parseTasks(data: unknown): LifeTask[] {
  return z.array(taskRowSchema).parse(data).map(toLifeTask);
}

/**
 * The user's open tasks (not done, not deleted), with project and tag names. One query
 * per request: Today's Focus card, Focus, the lists and projects share it.
 */
export const getOpenLifeTasks = cache(
  async (userId: string): Promise<LifeTask[]> => {
    const supabase = await createClient();
    const [{ data, error }, { data: bills, error: billsError }] =
      await Promise.all([
        supabase
          .from("life_tasks")
          .select(TASK_COLUMNS)
          .eq("user_id", userId)
          .is("completed_at", null)
          .is("deleted_at", null)
          .order("sort_order")
          .order("created_at")
          .order("id"),
        billTasks(supabase, userId),
      ]);
    if (error || billsError) throw new Error("Could not load tasks.");
    return withBillIds(parseTasks(data), bills);
  },
);

/** Bills' open tasks (up to 50), so the task sheet knows a bill's task without asking. */
function billTasks(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
) {
  return supabase
    .from("money_bills")
    .select("id, life_task_id")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .not("life_task_id", "is", null);
}

function withBillIds(
  tasks: LifeTask[],
  bills: { id: string; life_task_id: string | null }[],
): LifeTask[] {
  const billByTask = new Map(bills.map((bill) => [bill.life_task_id, bill.id]));
  return tasks.map((task) => ({
    ...task,
    billId: billByTask.get(task.id) ?? null,
  }));
}

/** Tasks completed since `since` (an ISO timestamp), newest first ("Show completed"). */
export async function getCompletedLifeTasks(
  userId: string,
  since: string,
): Promise<LifeTask[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_tasks")
    .select(TASK_COLUMNS)
    .eq("user_id", userId)
    .gte("completed_at", since)
    .is("deleted_at", null)
    .order("completed_at", { ascending: false })
    .limit(200);
  if (error) throw new Error("Could not load completed tasks.");
  return parseTasks(data);
}

export const getLifeTags = cache(async (userId: string): Promise<LifeTag[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_tags")
    .select("id, name")
    .eq("user_id", userId)
    .order("name");
  if (error) throw new Error("Could not load tags.");
  return data;
});

export type LifeProject = {
  id: string;
  name: string;
  notes: string | null;
  status: ProjectStatus;
  targetDate: IsoDate | null;
  areaId: string | null;
  sortOrder: number;
};

const projectRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  notes: z.string().nullable(),
  status: z.enum(PROJECT_STATUSES),
  target_date: z.string().nullable(),
  area_id: z.string().nullable(),
  sort_order: z.number(),
});

function toProject(row: z.infer<typeof projectRowSchema>): LifeProject {
  return {
    id: row.id,
    name: row.name,
    notes: row.notes,
    status: row.status,
    targetDate: row.target_date,
    areaId: row.area_id,
    sortOrder: row.sort_order,
  };
}

export type LifeArea = {
  id: string;
  name: string;
  color: AreaColor;
  sortOrder: number;
};

const areaRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: areaColorSchema,
  sort_order: z.number(),
});

/** The user's areas (projects' Business, Home…), in their order. */
export const getLifeAreas = cache(
  async (userId: string): Promise<LifeArea[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("life_areas")
      .select("id, name, color, sort_order")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at");
    if (error) throw new Error("Could not load areas.");
    return z
      .array(areaRowSchema)
      .parse(data)
      .map((row) => ({
        id: row.id,
        name: row.name,
        color: row.color,
        sortOrder: row.sort_order,
      }));
  },
);

export const getLifeProjects = cache(
  async (userId: string): Promise<LifeProject[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("life_projects")
      .select("id, name, notes, status, target_date, area_id, sort_order")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("sort_order")
      .order("name")
      .order("id");
    if (error) throw new Error("Could not load projects.");
    return z.array(projectRowSchema).parse(data).map(toProject);
  },
);

/** A deleted (still restorable) project's name, for its Undo toast; null otherwise. */
export async function getDeletedProjectName(
  userId: string,
  projectId: string,
): Promise<string | null> {
  if (!z.uuid().safeParse(projectId).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_projects")
    .select("name")
    .eq("user_id", userId)
    .eq("id", projectId)
    .not("deleted_at", "is", null)
    .maybeSingle();
  if (error) return null;
  return data?.name ?? null;
}

export type LifeNote = {
  id: string;
  title: string;
  body: string;
  projectId: string | null;
  projectName: string | null;
  tags: string[];
  tagIds: string[];
  updatedAt: string;
};

const noteRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  project_id: z.string().nullable(),
  updated_at: z.string(),
  project: projectNameSchema,
  tags: z.array(
    z.object({
      tag: z.object({ id: z.string(), name: z.string() }).nullable(),
    }),
  ),
});

const NOTE_COLUMNS =
  "id, title, body, project_id, updated_at, project:life_projects(name, deleted_at), tags:life_note_tags(tag:life_tags(id, name))";

function toNote(row: z.infer<typeof noteRowSchema>): LifeNote {
  const tags = row.tags
    .flatMap(({ tag }) => (tag ? [tag] : []))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    projectId: row.project_id,
    projectName: row.project?.name ?? null,
    tags: tags.map((tag) => tag.name),
    tagIds: tags.map((tag) => tag.id),
    updatedAt: row.updated_at,
  };
}

/** Open notes (for the Lists hub's tile). */
export const countLifeNotes = cache(async (userId: string): Promise<number> => {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("life_notes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("deleted_at", null);
  if (error) throw new Error("Could not load notes.");
  return count ?? 0;
});

/** Tag ids on the user's notes, one per link (for Tags' use counts). */
export async function getNoteTagIds(userId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_note_tags")
    .select("tag_id, note:life_notes!inner(deleted_at)")
    .eq("user_id", userId)
    .is("note.deleted_at", null);
  if (error) throw new Error("Could not load tags.");
  return data.map((row) => row.tag_id);
}

/** Done tasks in one project (the project page). */
export async function countDoneInProject(
  userId: string,
  projectId: string,
): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("life_tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("project_id", projectId)
    .not("completed_at", "is", null)
    .is("deleted_at", null);
  if (error) throw new Error("Could not load the project.");
  return count ?? 0;
}

/** Notes, last edited first; `query` filters titles and bodies. */
export const getLifeNotes = cache(
  async (userId: string, query = "", limit = 300): Promise<LifeNote[]> => {
    const supabase = await createClient();
    let request = supabase
      .from("life_notes")
      .select(NOTE_COLUMNS)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(limit);
    const pattern = likePattern(query);
    if (pattern)
      request = request.or(`title.ilike.${pattern},body.ilike.${pattern}`);
    const { data, error } = await request;
    if (error) throw new Error("Could not load notes.");
    return z.array(noteRowSchema).parse(data).map(toNote);
  },
);

export async function getLifeNote(
  userId: string,
  noteId: string,
): Promise<LifeNote | null> {
  if (!z.uuid().safeParse(noteId).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_notes")
    .select(NOTE_COLUMNS)
    .eq("user_id", userId)
    .eq("id", noteId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error("Could not load the note.");
  return data ? toNote(noteRowSchema.parse(data)) : null;
}

export type LifeSearchResults = {
  tasks: LifeTask[];
  projects: LifeProject[];
  notes: LifeNote[];
};

/** Tasks (open and done), projects and notes whose title or text contains `query`. */
export async function searchLife(
  userId: string,
  query: string,
): Promise<LifeSearchResults> {
  const pattern = likePattern(query);
  if (!pattern) return { tasks: [], projects: [], notes: [] };
  const supabase = await createClient();
  const [tasks, projects, notes, bills] = await Promise.all([
    supabase
      .from("life_tasks")
      .select(TASK_COLUMNS)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .or(`title.ilike.${pattern},notes.ilike.${pattern}`)
      .order("completed_at", { ascending: false, nullsFirst: true })
      .limit(50),
    supabase
      .from("life_projects")
      .select("id, name, notes, status, target_date")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .or(`name.ilike.${pattern},notes.ilike.${pattern}`)
      .limit(20),
    getLifeNotes(userId, query, 30),
    billTasks(supabase, userId),
  ]);
  if (tasks.error || projects.error || bills.error)
    throw new Error("Search failed.");
  return {
    tasks: withBillIds(parseTasks(tasks.data), bills.data),
    projects: z.array(projectRowSchema).parse(projects.data).map(toProject),
    notes,
  };
}

/** How many of `day`'s top 3 picks are done (they keep their rank): "Top 3 done". */
export async function countDoneTop3(
  userId: string,
  day: IsoDate,
): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("life_tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("top3_date", day)
    .not("top3_rank", "is", null)
    .not("completed_at", "is", null)
    .is("deleted_at", null);
  if (error) throw new Error("Could not load today's top 3.");
  return count ?? 0;
}

export type LifeReview = { steps: ReviewStep[]; done: boolean };

/** The steps done in the review of the week starting `weekStart` (a Monday). */
export const getLifeReview = cache(
  async (userId: string, weekStart: IsoDate): Promise<LifeReview> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("life_reviews")
      .select("steps, completed_at")
      .eq("user_id", userId)
      .eq("week_start", weekStart)
      .maybeSingle();
    if (error) throw new Error("Could not load the weekly review.");
    return {
      steps: (data?.steps ?? []).filter(isReviewStep),
      done: data?.completed_at != null,
    };
  },
);
