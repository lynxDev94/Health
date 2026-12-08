import { z } from "zod";

export const emptyToUndefined = (value: unknown) =>
  value === "" || value === null ? undefined : value;

/** Number fields: blank means unset; "1,5" (decimal comma) reads as 1.5. */
export const toNumberInput = (value: unknown) => {
  const empty = emptyToUndefined(
    typeof value === "string" ? value.trim() : value,
  );
  return typeof empty === "string" ? empty.replace(",", ".") : empty;
};

export const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess(
    toNumberInput,
    z.coerce.number({ error: "Enter a number." }).pipe(schema).optional(),
  );

/** Blank stays undefined (so the "missing" message can show); text becomes a number. */
const toNumberOrUndefined = (value: unknown) => {
  const input = toNumberInput(value);
  return typeof input === "string" ? Number(input) : input;
};

export const requiredNumber = (schema: z.ZodNumber, missing: string) =>
  z.preprocess(
    toNumberOrUndefined,
    z
      .number({
        error: (issue) =>
          issue.input === undefined ? missing : "Enter a number.",
      })
      .pipe(schema),
  );

/** Optional free text: trimmed, blank becomes null. */
export const optionalText = (max: number, tooLong: string) =>
  z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : value),
    z
      .string()
      .max(max, tooLong)
      .optional()
      .transform((text) => text || null),
  );

/** What a form shows after a failed save. */
export type FormState = {
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
  /** what was submitted, so a failed save doesn't clear the form */
  values?: Record<string, string | string[]>;
};

export function fieldErrorsFrom(error: z.ZodError): FormState["fieldErrors"] {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}

/** Reads single and multi-value fields from FormData (strings only). */
export function readForm(
  formData: FormData,
  fields: { single?: readonly string[]; multi?: readonly string[] },
): Record<string, string | string[]> {
  const values: Record<string, string | string[]> = {};
  for (const key of fields.single ?? []) {
    const value = formData.get(key);
    if (typeof value === "string") values[key] = value;
  }
  for (const key of fields.multi ?? []) {
    values[key] = formData.getAll(key).filter((v) => typeof v === "string");
  }
  return values;
}
