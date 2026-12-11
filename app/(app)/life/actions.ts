"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { addDays } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import { NUDGE_DAYS, TASK_TITLE_MAX } from "@/lib/life/constants";
import type { Top3Candidate } from "@/lib/life/top3";
import { taskMeta } from "@/lib/life/format";
import {
  type BillPrompt,
  getBillPromptForTask,
} from "@/lib/money/bill-queries";
import { getOpenLifeTasks } from "@/lib/life/queries";
import { isScheduleDate, SCHEDULE_DATE_ERROR } from "@/lib/life/schedule-date";
import { setTagLinks } from "@/lib/life/tag-links";
import {
  normalizeTaskEdit,
  repeatColumns,
  taskEditSchema,
} from "@/lib/life/task-edit";
import { LIFE_LISTS } from "@/lib/rules/gtd/effective-list";
import { top3Candidates } from "@/lib/rules/gtd/focus";
import { nextRepeatDates, repeatRuleOf } from "@/lib/rules/gtd/recurrence";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
/** money_bill_task_guard: a bill's task is ticked by paying the bill ("How much?"). */
const BILL_TASK = "MB001";
/** money_bill_task_guard: a paid bill task can't be reopened while a newer one is open. */
const BILL_PAID = "MB002";
const PAY_IN_MONEY = "This task pays a bill: pay it in Money.";

const taskIdSchema = z.uuid();
const titleSchema = z
  .string()
  .trim()
  .min(1, "Type something first.")
  .max(TASK_TITLE_MAX, `Keep it under ${TASK_TITLE_MAX} characters.`);

async function context() {
  const user = await requireAppUser();
  return { user, supabase: await createClient() };
}

export type CompleteResult =
  | {
      ok: true;
      /** false when the task was already done or is gone */
      changed: boolean;
    }
  /** bill: the task pays a bill, so the tick opens "How much?" instead. */
  | { ok: false; error: string; bill?: BillPrompt };

/**
 * Marks an open task done; a repeating one gets its next copy (life_complete_task), with
 * dates from the recurrence rules. Safe to retry: a done task stays as it is.
 */
export async function completeTask(taskId: string): Promise<CompleteResult> {
  const id = taskIdSchema.safeParse(taskId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();
  const result = await completeOpenTask(supabase, user, id.data);
  if (result.ok) refresh();
  return result;
}

type Context = Awaited<ReturnType<typeof context>>;

/** Completes one of the user's open tasks through life_complete_task (no refresh). */
async function completeOpenTask(
  supabase: Context["supabase"],
  user: Context["user"],
  taskId: string,
): Promise<CompleteResult> {
  const { data: task, error: readError } = await supabase
    .from("life_tasks")
    .select(
      "due_date, show_from, repeat_kind, repeat_weekdays, repeat_month_day, repeat_every_days",
    )
    .eq("id", taskId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .is("completed_at", null)
    .maybeSingle();
  if (readError) return { ok: false, error: SAVE_FAILED };
  if (!task) return { ok: true, changed: false };

  const rule = repeatRuleOf({
    repeatKind: task.repeat_kind,
    repeatWeekdays: task.repeat_weekdays,
    repeatMonthDay: task.repeat_month_day,
    repeatEveryDays: task.repeat_every_days,
  });
  const next = rule
    ? nextRepeatDates(
        { dueDate: task.due_date, showFrom: task.show_from },
        rule,
        userToday(user),
      )
    : null;
  const { data, error } = await supabase.rpc("life_complete_task", {
    p_task_id: taskId,
    p_next_due: next?.dueDate ?? undefined,
    p_next_show_from: next?.showFrom ?? undefined,
  });
  if (error?.code === BILL_TASK) return billRefusal(user, taskId);
  if (error) return { ok: false, error: SAVE_FAILED };
  return { ok: true, changed: data[0]?.changed === true };
}

/** A bill's task refused the tick: what "How much?" needs (never the raw error). */
async function billRefusal(
  user: Context["user"],
  taskId: string,
): Promise<{ ok: false; error: string; bill?: BillPrompt }> {
  const bill = await getBillPromptForTask(user.id, taskId, userToday(user));
  return bill
    ? { ok: false, error: PAY_IN_MONEY, bill }
    : { ok: false, error: SAVE_FAILED };
}

/**
 * Reopens a done task with its top 3 rank (life_reopen_task). As Undo right after
 * completing (`undo`), it also removes a repeating task's next copy while that's still
 * open. If another open task took the rank meanwhile, the task comes back without it.
 */
export async function reopenTask(
  taskId: string,
  options: { undo?: boolean } = {},
): Promise<ActionResult> {
  const id = taskIdSchema.safeParse(taskId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { supabase } = await context();
  const { error } = await supabase.rpc("life_reopen_task", {
    p_task_id: id.data,
    p_remove_next: options.undo === true,
  });
  if (error?.code === BILL_PAID)
    return {
      ok: false,
      error:
        "This bill is paid. To change it, edit or delete the payment in Money.",
    };
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

/** "Pick today's 3": the tasks in tap order (up to 3) become today's top 3. */
export async function setTop3(taskIds: string[]): Promise<ActionResult> {
  const ids = z.array(taskIdSchema).max(3).safeParse(taskIds);
  if (!ids.success || new Set(ids.data).size !== ids.data.length)
    return { ok: false, error: "Pick up to 3 tasks." };
  const { user, supabase } = await context();
  const { error } = await supabase.rpc("life_set_top3", {
    p_date: userToday(user),
    p_task_ids: ids.data,
  });
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "One of those tasks is gone. Pick again." };
  if (error) return { ok: false, error: SAVE_FAILED };

  refresh();
  return { ok: true };
}

const NO_DATA_FOUND = "P0002";

/** "Pick from all of Next": the Next tasks the sheet doesn't already suggest. */
export async function listMoreTop3Candidates(): Promise<
  { ok: true; candidates: Top3Candidate[] } | { ok: false; error: string }
> {
  const user = await requireAppUser();
  try {
    const today = userToday(user);
    const { more } = top3Candidates(await getOpenLifeTasks(user.id), today);
    return {
      ok: true,
      candidates: more.map((task) => ({
        id: task.id,
        title: task.title,
        meta: taskMeta(task, today),
      })),
    };
  } catch {
    return { ok: false, error: "Couldn't load Next. Try again." };
  }
}

/** Quick capture: a new item in the inbox. */
const captureOptionsSchema = z.object({
  starred: z.boolean().default(false),
  tagId: z.uuid().nullable().default(null),
  dueDate: isoDateSchema.nullable().default(null),
});

export type CaptureOptions = z.input<typeof captureOptionsSchema>;

/** The capture sheet (19a): a title into the Inbox, optionally starred, tagged and dated. */
export async function captureTask(
  title: string,
  options: CaptureOptions = {},
): Promise<ActionResult> {
  const parsed = titleSchema.safeParse(title);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid." };
  }
  const extra = captureOptionsSchema.safeParse(options);
  if (!extra.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();
  const { data, error } = await supabase
    .from("life_tasks")
    .insert({
      title: parsed.data,
      list: "inbox",
      starred: extra.data.starred,
      due_date: extra.data.dueDate,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: SAVE_FAILED };
  if (extra.data.tagId) {
    // The composite foreign key refuses another user's tag; the item is saved either way.
    await setTagLinks(
      supabase,
      { table: "life_task_tags", column: "task_id" },
      user.id,
      data.id,
      [extra.data.tagId],
    );
  }

  refresh();
  return { ok: true };
}

/** Add to Focus / Remove from Focus (the star). */
export async function setStarred(
  taskId: string,
  starred: boolean,
): Promise<ActionResult> {
  return updateOpenTask(taskId, { starred: starred === true });
}

const movableListSchema = z.enum(
  LIFE_LISTS.filter((list) => list !== "scheduled") as [
    "inbox",
    "next",
    "waiting",
    "someday",
  ],
);

/** Moves an open task to another list ("→ Next" on Someday, and its Undo). */
export async function moveTask(
  taskId: string,
  list: string,
): Promise<ActionResult> {
  const parsed = movableListSchema.safeParse(list);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  return updateOpenTask(taskId, { list: parsed.data, show_from: null });
}

export type NudgeResult =
  { ok: true; previous: string | null } | { ok: false; error: string };

/** "I followed up": the next follow-up is NUDGE_DAYS from today. */
export async function nudgeTask(taskId: string): Promise<NudgeResult> {
  const id = taskIdSchema.safeParse(taskId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();
  const { data, error: readError } = await supabase
    .from("life_tasks")
    .select("follow_up_date")
    .eq("id", id.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (readError || !data) return { ok: false, error: SAVE_FAILED };

  const next = addDays(userToday(user), NUDGE_DAYS);
  const result = await updateOpenTask(id.data, { follow_up_date: next });
  return result.ok ? { ok: true, previous: data.follow_up_date } : result;
}

/** Undo for nudgeTask. */
export async function setFollowUp(
  taskId: string,
  date: string | null,
): Promise<ActionResult> {
  const parsed = isoDateSchema.nullable().safeParse(date);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  return updateOpenTask(taskId, { follow_up_date: parsed.data });
}

export type TaskEditResult =
  | {
      ok: true;
      /** "Do it now" on a bill's task: saved but not done; "How much?" finishes it. */
      bill?: BillPrompt;
    }
  | { ok: false; error: string; field?: string };

/** Saves the task sheet: every field at once, tags included. */
export async function updateTask(
  taskId: string,
  edit: unknown,
  /** Inbox processing's "Do it now": edit and complete in one update. */
  options: { complete?: boolean } = {},
): Promise<TaskEditResult> {
  const id = taskIdSchema.safeParse(taskId);
  const parsed = taskEditSchema.safeParse(edit);
  if (!id.success) return { ok: false, error: "Invalid request." };
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue?.message ?? "Check the fields.",
      field: issue ? String(issue.path[0]) : undefined,
    };
  }
  const { user, supabase } = await context();
  const today = userToday(user);
  // Changed to Scheduled (or its day changed) without a later day: refuse, rather than
  // landing in Next without a word. A page kept open past midnight can send one.
  if (
    parsed.data.list === "scheduled" &&
    !isScheduleDate(parsed.data.showFrom, today)
  ) {
    const { data: stored } = await supabase
      .from("life_tasks")
      .select("list, show_from")
      .eq("id", id.data)
      .eq("user_id", user.id)
      .maybeSingle();
    if (
      stored?.list !== "scheduled" ||
      stored.show_from !== parsed.data.showFrom
    )
      return { ok: false, error: SCHEDULE_DATE_ERROR, field: "showFrom" };
  }
  const normalized = normalizeTaskEdit(parsed.data, today);
  // A bill's task repeats through its bill (paying creates the next one): never by
  // Life's own repeat, even from a sheet opened before the task became a bill's.
  let task = normalized;
  if (normalized.repeat !== null) {
    const { data: bill, error: billError } = await supabase
      .from("money_bills")
      .select("id")
      .eq("user_id", user.id)
      .eq("life_task_id", id.data)
      .is("deleted_at", null)
      .maybeSingle();
    if (billError) return { ok: false, error: SAVE_FAILED };
    if (bill) task = { ...normalized, repeat: null };
  }

  const completeHere = options.complete === true && task.repeat === null;
  const save = (complete: boolean) =>
    supabase
      .from("life_tasks")
      .update({
        title: task.title,
        notes: task.notes,
        starred: task.starred,
        list: task.list,
        project_id: task.projectId,
        due_date: task.dueDate,
        show_from: task.showFrom,
        waiting_for: task.waitingFor,
        follow_up_date: task.followUpDate,
        ...repeatColumns(task.repeat),
        // A repeating task completes through life_complete_task below (its next copy).
        ...(complete ? { completed_at: new Date().toISOString() } : {}),
      })
      .eq("id", id.data)
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .select("id");
  let { data, error } = await save(completeHere);
  // A bill's task: save the edit, then "How much?" ticks it.
  let bill: BillPrompt | undefined;
  if (error?.code === BILL_TASK) {
    const refused = await billRefusal(user, id.data);
    if (!refused.bill) return { ok: false, error: refused.error };
    bill = refused.bill;
    ({ data, error } = await save(false));
  }
  if (error?.code === FOREIGN_KEY_VIOLATION)
    return {
      ok: false,
      error: "That project no longer exists.",
      field: "projectId",
    };
  if (error || !data || data.length === 0)
    return { ok: false, error: SAVE_FAILED };

  const { error: tagError } = await setTagLinks(
    supabase,
    { table: "life_task_tags", column: "task_id" },
    user.id,
    id.data,
    task.tagIds,
  );
  if (tagError) return { ok: false, error: SAVE_FAILED, field: "tagIds" };

  if (options.complete === true && task.repeat !== null) {
    const completed = await completeOpenTask(supabase, user, id.data);
    if (!completed.ok && !completed.bill)
      return { ok: false, error: completed.error };
    if (!completed.ok) bill = completed.bill;
  }

  refresh();
  return bill ? { ok: true, bill } : { ok: true };
}

/**
 * Saves a group's new order (drag to reorder, Move up/down): the tasks swap the positions
 * they hold (life_reorder_tasks). Its own Undo sends the previous order.
 */
export async function reorderTasks(taskIds: string[]): Promise<ActionResult> {
  const ids = z.array(taskIdSchema).min(1).max(200).safeParse(taskIds);
  if (!ids.success || new Set(ids.data).size !== ids.data.length)
    return { ok: false, error: "Invalid request." };
  const { supabase } = await context();
  const { error } = await supabase.rpc("life_reorder_tasks", {
    p_task_ids: ids.data,
  });
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "A task changed meanwhile. Try again." };
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

/** Deletes a task with Undo (restoreTask). Tasks deleted over a day ago go for good. */
export async function deleteTask(taskId: string): Promise<ActionResult> {
  const id = taskIdSchema.safeParse(taskId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();
  const { error } = await supabase
    .from("life_tasks")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null);
  if (error) return { ok: false, error: SAVE_FAILED };

  // Purge earlier deletes (past their Undo) after the response; a failure changes nothing.
  after(async () => {
    await supabase
      .from("life_tasks")
      .delete()
      .eq("user_id", user.id)
      .lt("deleted_at", new Date(Date.now() - PURGE_AFTER_MS).toISOString());
  });

  refresh();
  return { ok: true };
}

const PURGE_AFTER_MS = 24 * 60 * 60 * 1000;

/** Undo for deleteTask. */
export async function restoreTask(taskId: string): Promise<ActionResult> {
  const id = taskIdSchema.safeParse(taskId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();
  const { error } = await supabase
    .from("life_tasks")
    .update({ deleted_at: null })
    .eq("id", id.data)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

const addTaskSchema = z.object({
  title: titleSchema,
  projectId: z.uuid().nullable(),
  list: movableListSchema,
});

/** A new task straight into a list, e.g. "Add task to Car sale" (Next, in that project). */
export async function addTask(input: {
  title: string;
  projectId: string | null;
  list: string;
}): Promise<ActionResult> {
  const parsed = addTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid." };
  }
  const { supabase } = await context();
  const { error } = await supabase.from("life_tasks").insert({
    title: parsed.data.title,
    project_id: parsed.data.projectId,
    list: parsed.data.list,
  });
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}

const FOREIGN_KEY_VIOLATION = "23503";

type OpenTaskPatch = {
  starred?: boolean;
  list?: "inbox" | "next" | "waiting" | "someday";
  show_from?: null;
  follow_up_date?: string | null;
};

async function updateOpenTask(
  taskId: string,
  patch: OpenTaskPatch,
): Promise<ActionResult> {
  const id = taskIdSchema.safeParse(taskId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { user, supabase } = await context();
  const { error } = await supabase
    .from("life_tasks")
    .update(patch)
    .eq("id", id.data)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .is("completed_at", null);
  if (error) return { ok: false, error: SAVE_FAILED };
  refresh();
  return { ok: true };
}
