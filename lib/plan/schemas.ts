import { z } from "zod";

import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { PLAN_COLORS, PLAN_REPEAT_KINDS } from "@/lib/rules/plan/types";

export const PLAN_TITLE_MAX = 80;
export const PLAN_NOTE_MAX = 500;

const dateSchema = isoDateSchema.refine(
  (date) => date >= "2000-01-01" && date <= "2100-12-31",
  "Pick a date between 2000 and 2100.",
);

const wallTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30.");

/** What the Add / edit sheet sends (25c). */
export const planItemInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Give it a title.")
      .max(
        PLAN_TITLE_MAX,
        `Keep the title under ${PLAN_TITLE_MAX} characters.`,
      ),
    note: z
      .string()
      .trim()
      .max(PLAN_NOTE_MAX, `Keep the note under ${PLAN_NOTE_MAX} characters.`)
      .transform((note) => (note === "" ? null : note))
      .nullable(),
    color: z.enum(PLAN_COLORS),
    date: dateSchema,
    allDay: z.boolean(),
    startTime: wallTimeSchema.nullable(),
    endTime: wallTimeSchema.nullable(),
    repeatKind: z.enum(PLAN_REPEAT_KINDS),
    repeatWeekdays: z.array(z.number().int().min(1).max(7)).max(7).nullable(),
    repeatUntil: dateSchema.nullable(),
  })
  .transform((input) => ({
    ...input,
    // All day has no times; only weekly keeps weekdays; only a repeat has an end.
    startTime: input.allDay ? null : input.startTime,
    endTime: input.allDay ? null : input.endTime,
    repeatWeekdays:
      input.repeatKind === "weekly"
        ? [...new Set(input.repeatWeekdays ?? [])].sort((a, b) => a - b)
        : null,
    repeatUntil: input.repeatKind === "none" ? null : input.repeatUntil,
  }))
  .superRefine((input, context) => {
    if (!input.allDay && (input.startTime === null || input.endTime === null))
      context.addIssue({
        code: "custom",
        message: "Pick a start and an end time.",
      });
    if (
      input.startTime !== null &&
      input.endTime !== null &&
      input.endTime <= input.startTime
    )
      context.addIssue({ code: "custom", message: "End after it starts." });
    if (
      input.repeatKind === "weekly" &&
      (input.repeatWeekdays ?? []).length === 0
    )
      context.addIssue({
        code: "custom",
        message: "Pick at least one weekday.",
      });
    if (input.repeatUntil !== null && input.repeatUntil < input.date)
      context.addIssue({
        code: "custom",
        message: "End the repeat on or after the first day.",
      });
  });

export type PlanItemInput = z.input<typeof planItemInputSchema>;
export type PlanItemValues = z.output<typeof planItemInputSchema>;

/** The table's columns for a saved item. */
export function planItemColumns(values: PlanItemValues) {
  return {
    title: values.title,
    note: values.note,
    color: values.color,
    date: values.date,
    all_day: values.allDay,
    start_time: values.startTime,
    end_time: values.endTime,
    repeat_kind: values.repeatKind,
    repeat_weekdays: values.repeatWeekdays,
    repeat_until: values.repeatUntil,
  };
}
