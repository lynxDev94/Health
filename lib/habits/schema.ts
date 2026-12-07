import { z } from "zod";

import { HABIT_FREQUENCIES, HABIT_TYPES } from "./types";

import { CHALLENGE_OPTIONS, NAME_MAX, UNIT_MAX } from "./constants";

export { CHALLENGE_OPTIONS, NAME_MAX, UNIT_MAX };

const emptyToUndefined = (value: unknown) =>
  value === "" || value === null ? undefined : value;

/** Number fields: blank means unset; "1,5" (decimal comma) reads as 1.5. */
const toNumberInput = (value: unknown) => {
  const empty = emptyToUndefined(
    typeof value === "string" ? value.trim() : value,
  );
  return typeof empty === "string" ? empty.replace(",", ".") : empty;
};

const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess(
    toNumberInput,
    z.coerce.number({ error: "Enter a number." }).pipe(schema).optional(),
  );

/** Raw form fields (strings from FormData), validated and normalised. */
export const habitFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Give the habit a name.")
      .max(NAME_MAX, `Keep the name under ${NAME_MAX} characters.`),
    type: z.enum(HABIT_TYPES),
    frequency: z.enum(HABIT_FREQUENCIES),
    target: optionalNumber(
      z.number().positive("Target must be above 0.").max(1_000_000),
    ),
    unit: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .max(UNIT_MAX)
        .transform((unit) => unit || undefined)
        .optional(),
    ),
    step: optionalNumber(
      z.number().positive("Step must be above 0.").max(1_000_000),
    ),
    perWeekTarget: optionalNumber(z.number().int().min(1).max(6)),
    days: z.array(z.coerce.number().int().min(1).max(7)).max(7).default([]),
    challengeDays: optionalNumber(z.number().int().min(1).max(365)),
  })
  .superRefine((form, ctx) => {
    if (form.type === "amount") {
      if (form.target === undefined)
        ctx.addIssue({
          code: "custom",
          path: ["target"],
          message: "Set a daily target.",
        });
      if (form.step === undefined)
        ctx.addIssue({
          code: "custom",
          path: ["step"],
          message: "Set how much + adds.",
        });
    }
    if (form.type === "avoid" && form.frequency !== "daily") {
      ctx.addIssue({
        code: "custom",
        path: ["frequency"],
        message: "Avoid habits are tracked every day.",
      });
    }
    if (form.frequency === "per_week" && form.perWeekTarget === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["perWeekTarget"],
        message: "Pick how many times a week.",
      });
    }
    if (form.frequency === "set_days" && form.days.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["days"],
        message: "Pick at least one day.",
      });
    }
  })
  .transform((form) => ({
    name: form.name,
    type: form.type,
    frequency: form.frequency,
    // Only the fields that belong to the chosen type/frequency are kept.
    target: form.type === "amount" ? (form.target ?? null) : null,
    unit: form.type === "amount" ? (form.unit ?? null) : null,
    step: form.type === "amount" ? (form.step ?? null) : null,
    per_week_target:
      form.frequency === "per_week" ? (form.perWeekTarget ?? null) : null,
    days:
      form.frequency === "set_days"
        ? [...new Set(form.days)].sort((a, b) => a - b)
        : null,
    challenge_days: form.challengeDays ?? null,
  }));

export type HabitFormValues = z.output<typeof habitFormSchema>;

export type HabitFormRaw = ReturnType<typeof habitFormFromData>;

/** Reads the habit form's FormData into the schema's raw shape. */
export function habitFormFromData(formData: FormData) {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : undefined;
  };
  return {
    name: text("name") ?? "",
    type: text("type"),
    frequency: text("frequency"),
    target: text("target"),
    unit: text("unit"),
    step: text("step"),
    perWeekTarget: text("perWeekTarget"),
    days: formData.getAll("days").filter((d) => typeof d === "string"),
    challengeDays: text("challengeDays"),
  };
}

export const habitIdSchema = z.uuid();
