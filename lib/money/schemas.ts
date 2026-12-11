import { z } from "zod";

import { isoDateSchema } from "@/lib/dates/iso-date-schema";

import { MAX_AMOUNT_CENTS, parseAmountCents } from "./amount";
import { BILL_NAME_MAX } from "@/lib/rules/money/bills";
import { SPLIT_STEP_CENTS } from "@/lib/rules/money/goals";
import { CATEGORY_COLORS, CATEGORY_NAME_MAX } from "./categories";
import { GOAL_NAME_MAX, ACCOUNT_NAME_MAX, parseBalanceCents } from "./goals";

// Server-side validation, kept apart from the client helpers so screens don't load zod.

export const NOTE_MAX = 80;

/** Line breaks and other control characters, C1 too (a tab is only spacing). */
const NOT_ONE_LINE = /[\u0000-\u0008\u000a-\u001f\u007f-\u009f\u2028\u2029]/;

/**
 * One line, trimmed, 1–30 characters. A line break inside the name is refused rather
 * than joined up, so the name saved is the one typed. (The database checks the trim and
 * the length.)
 */
export const categoryNameSchema = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => !NOT_ONE_LINE.test(value), "Keep the name on one line.")
  .transform((value) => value.replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(1, "Give the category a name.")
      .max(CATEGORY_NAME_MAX, `Keep it under ${CATEGORY_NAME_MAX} characters.`),
  );

export const categoryColorSchema = z.enum(CATEGORY_COLORS, {
  error: "Pick a colour.",
});

/** Cents, as an integer; 0 is allowed only where `min` says so. */
export const centsSchema = (min: number) =>
  z.number().int().min(min).max(MAX_AMOUNT_CENTS);

/** What was typed into an amount field ("23,40"), as cents. */
export const typedAmountSchema = z
  .string()
  .max(20)
  .transform((value, context) => {
    const cents = parseAmountCents(value);
    if (cents === null) {
      context.addIssue({
        code: "custom",
        message: "Enter an amount, like 23.40.",
      });
      return z.NEVER;
    }
    return cents;
  });

export const limitSchema = centsSchema(1).nullable();

export const categorySchema = z.object({
  name: categoryNameSchema,
  color: categoryColorSchema,
  limitCents: limitSchema,
});

export const noteSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(z.string().max(NOTE_MAX, `Keep the note under ${NOTE_MAX} characters.`))
  .transform((value) => (value === "" ? null : value));

export const transactionSchema = z.object({
  kind: z.enum(["expense", "income"]),
  amount: typedAmountSchema,
  categoryId: z.uuid().nullable(),
  note: noteSchema,
  occurredOn: isoDateSchema,
});

export const setupSchema = z.object({
  usualSalaryCents: centsSchema(1),
  usualSavingsCents: centsSchema(0),
  paydayDay: z.number().int().min(1).max(31),
  categories: z
    .array(z.object({ name: categoryNameSchema, color: categoryColorSchema }))
    .max(29),
});

/** A payday's goal split (23b): up to 20 goals, each once, in €10 steps. */
export const splitSchema = z
  .array(
    z.object({
      goalId: z.uuid(),
      cents: centsSchema(1).multipleOf(SPLIT_STEP_CENTS),
    }),
  )
  .max(20)
  .refine(
    (split) => new Set(split.map((part) => part.goalId)).size === split.length,
  );

export const startPeriodSchema = z.object({
  salary: typedAmountSchema,
  savingsCents: centsSchema(0),
  startDate: isoDateSchema,
  split: splitSchema,
});

export const idsSchema = (max: number) =>
  z
    .array(z.uuid())
    .min(1)
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length);

/** Bills (24b). */

export const billSchema = z.object({
  name: z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(1, "Give the bill a name.")
        .max(BILL_NAME_MAX, `Keep it under ${BILL_NAME_MAX} characters.`),
    ),
  categoryId: z.uuid("Pick a category."),
  dueDay: z.number().int().min(1).max(31),
  /** the cycle the bill's open task is for */
  nextDue: isoDateSchema,
  repeat: z.enum(["monthly", "every_2_months", "yearly"]),
  amountVaries: z.boolean(),
  /** "" = none */
  usualAmount: z
    .string()
    .max(20)
    .transform((value, context) => {
      if (value.trim() === "") return null;
      const cents = parseAmountCents(value);
      if (cents === null) {
        context.addIssue({
          code: "custom",
          message: "Enter an amount, like 48.",
        });
        return z.NEVER;
      }
      return cents;
    }),
});

/** "How much?" when paying a bill: an amount, or null for "Skip this time". */
export const billPaymentSchema = z.object({
  billId: z.uuid(),
  /** the cycle being paid (a retry can't pay the next one) */
  due: isoDateSchema,
  amount: typedAmountSchema.nullable(),
  paidOn: isoDateSchema,
});

export const billUndoSchema = z.object({
  billId: z.uuid(),
  expenseId: z.uuid().nullable(),
  paidTaskId: z.uuid(),
  nextTaskId: z.uuid(),
  paidDue: isoDateSchema,
});

/** Goals (24c, 24d). */

const oneLine = (max: number, empty: string) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(
      z.string().min(1, empty).max(max, `Keep it under ${max} characters.`),
    );

/** Typed whole or decimal euros, "" for none (0). */
const optionalAmountSchema = z
  .string()
  .max(20)
  .transform((value, context) => {
    if (/^\s*(?:€\s*)?(?:0+(?:[.,]0{0,2})?)?\s*$/.test(value)) return 0;
    const cents = parseAmountCents(value);
    if (cents === null) {
      context.addIssue({
        code: "custom",
        message: "Enter an amount, like 200.",
      });
      return z.NEVER;
    }
    return cents;
  });

export const goalSchema = z.object({
  name: oneLine(GOAL_NAME_MAX, "Give the goal a name."),
  target: typedAmountSchema.pipe(z.number().min(100, "Aim for at least €1.")),
  /** "2027-09" (the month input), "" = no date */
  targetMonth: z
    .string()
    .regex(/^(\d{4}-(0[1-9]|1[0-2]))?$/, "Pick a month.")
    .transform((value) => (value === "" ? null : `${value}-01`)),
  color: z.enum(CATEGORY_COLORS, { error: "Pick a colour." }),
  onPayday: z.boolean(),
});

export const newGoalSchema = goalSchema.extend({
  alreadySaved: optionalAmountSchema,
});

export const goalMoneySchema = z.object({
  goalId: z.uuid(),
  amount: typedAmountSchema,
  direction: z.enum(["add", "take"]),
});

/** Net worth accounts (22a). */

export const accountNameSchema = oneLine(
  ACCOUNT_NAME_MAX,
  "Give the account a name.",
);

/** A balance as typed: "1200", "-350.20" (a card), "0". */
export const balanceSchema = z
  .string()
  .max(20)
  .transform((value, context) => {
    const cents = parseBalanceCents(value);
    if (cents === null) {
      context.addIssue({
        code: "custom",
        message: "Enter a balance, like 1200 or -350.",
      });
      return z.NEVER;
    }
    return cents;
  });
