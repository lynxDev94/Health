import { z } from "zod";

import type { IsoDate } from "@/lib/dates/iso-date";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { LIFE_LISTS, type LifeList } from "@/lib/rules/gtd/effective-list";

import { TASK_NOTES_MAX, TASK_TITLE_MAX, WAITING_FOR_MAX } from "./constants";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters.`)
    .transform((value) => (value === "" ? null : value))
    .nullable();

/** A repeat rule as the task sheet sends it; the same limits as the database checks. */
export const repeatRuleSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("daily") }),
  z.object({
    kind: z.literal("weekly"),
    weekdays: z
      .array(z.number().int().min(1).max(7))
      .min(1, "Pick at least one day.")
      .max(7)
      .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  }),
  z.object({
    kind: z.literal("monthly"),
    monthDay: z
      .number({ error: "Enter a day from 1 to 31." })
      .int()
      .min(1, "Enter a day from 1 to 31.")
      .max(31, "Enter a day from 1 to 31."),
  }),
  z.object({
    kind: z.literal("after_completion"),
    everyDays: z
      .number({ error: "Enter a number of days." })
      .int()
      .min(1, "At least every day.")
      .max(365, "Up to every 365 days."),
  }),
]);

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
  repeat: repeatRuleSchema.nullable(),
});

export type TaskEdit = z.infer<typeof taskEditSchema>;

/** The repeat columns for a rule (all null when it doesn't repeat). */
export function repeatColumns(rule: TaskEdit["repeat"]) {
  return {
    repeat_kind: rule?.kind ?? null,
    repeat_weekdays: rule?.kind === "weekly" ? rule.weekdays : null,
    repeat_month_day: rule?.kind === "monthly" ? rule.monthDay : null,
    repeat_every_days:
      rule?.kind === "after_completion" ? rule.everyDays : null,
  };
}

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
