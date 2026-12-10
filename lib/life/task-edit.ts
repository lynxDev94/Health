import { z } from "zod";

import type { IsoDate } from "@/lib/dates/iso-date";
import { isoDateSchema } from "@/lib/dates/iso-date";
import { LIFE_LISTS, type LifeList } from "@/lib/rules/gtd/effective-list";

import { TASK_NOTES_MAX, TASK_TITLE_MAX, WAITING_FOR_MAX } from "./constants";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters.`)
    .transform((value) => (value === "" ? null : value))
    .nullable();

/** What the task sheet sends. Dates are local calendar days or null. */
export const taskEditSchema = z.object({
  // One line: Enter in the title box must not break the list rows.
  title: z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(1, "Give the task a title.")
        .max(TASK_TITLE_MAX, `Keep it under ${TASK_TITLE_MAX} characters.`),
    ),
  notes: optionalText(TASK_NOTES_MAX),
  starred: z.boolean(),
  list: z.enum(LIFE_LISTS),
  projectId: z.uuid().nullable(),
  tagIds: z.array(z.uuid()).max(20),
  dueDate: isoDateSchema.nullable(),
  showFrom: isoDateSchema.nullable(),
  waitingFor: optionalText(WAITING_FOR_MAX),
  followUpDate: isoDateSchema.nullable(),
});

export type TaskEdit = z.infer<typeof taskEditSchema>;

/** Lists a later show-from day moves into Scheduled. Waiting and Someday keep their list. */
const SCHEDULABLE: readonly LifeList[] = ["inbox", "next", "scheduled"];

/**
 * Keeps list, show-from and the Waiting fields consistent: a show-from day after today
 * puts an Inbox or Next task in Scheduled, Scheduled without a later day becomes Next,
 * and only a Waiting task keeps who it waits for and its follow-up day.
 */
export function normalizeTaskEdit(edit: TaskEdit, today: IsoDate): TaskEdit {
  const later = edit.showFrom !== null && edit.showFrom > today;
  let list: LifeList = edit.list;
  if (later && SCHEDULABLE.includes(list)) list = "scheduled";
  if (list === "scheduled" && !later) list = "next";
  const waiting = list === "waiting";
  return {
    ...edit,
    list,
    showFrom: later ? edit.showFrom : null,
    waitingFor: waiting ? edit.waitingFor : null,
    followUpDate: waiting ? edit.followUpDate : null,
  };
}
