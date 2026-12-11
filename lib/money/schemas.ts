import { z } from "zod";

import { isoDateSchema } from "@/lib/dates/iso-date-schema";

import { MAX_AMOUNT_CENTS, parseAmountCents } from "./amount";
import { BILL_NAME_MAX } from "@/lib/rules/money/bills";
import { CATEGORY_COLORS, CATEGORY_NAME_MAX } from "./categories";

// Server-side validation, kept apart from the client helpers so screens don't load zod.

export const NOTE_MAX = 80;

/** One line, trimmed, 1–30 characters (the database checks the same). */
export const categoryNameSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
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

export const startPeriodSchema = z.object({
  salary: typedAmountSchema,
  savingsCents: centsSchema(0),
  startDate: isoDateSchema,
});

/** A deleted period, as its Undo puts it back. */
export const periodSnapshotSchema = z.object({
  startDate: isoDateSchema.refine((date) => date >= "2000-01-01"),
  salaryCents: centsSchema(1),
  savingsCents: centsSchema(0),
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
