"use client";

import {
  type FormEvent,
  type ReactNode,
  useId,
  useState,
  useTransition,
} from "react";

import type { CategoryResult } from "@/app/(app)/money/actions";
import { Field, inputClass } from "@/components/ui/field";
import { amountInputValue, parseAmountCents } from "@/lib/money/amount";
import {
  CATEGORY_COLOR_NAMES,
  CATEGORY_COLORS,
  CATEGORY_DUPLICATE,
  CATEGORY_NAME_MAX,
  type CategoryColor,
  firstFreeColor,
  hasCategoryNamed,
} from "@/lib/money/categories";

type Input = { name: string; color: CategoryColor; limitCents: number | null };
type FieldName = "name" | "color" | "limit";

/** Name, colour and an optional limit of a category (New category, edit sheet). */
export function CategoryForm({
  initial,
  categories,
  exceptId,
  submitLabel,
  onSubmit,
  onSaved,
  children,
}: {
  initial?: Input;
  /** the others, to catch a duplicate name before saving */
  categories: readonly { id: string; name: string; color?: string }[];
  exceptId?: string;
  submitLabel: string;
  onSubmit: (input: Input) => Promise<CategoryResult>;
  onSaved: (categoryId: string, input: Input) => void;
  children?: ReactNode;
}) {
  const id = useId();
  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState<CategoryColor>(
    initial?.color ?? firstFreeColor(categories),
  );
  const [limit, setLimit] = useState(
    initial?.limitCents ? amountInputValue(initial.limitCents) : "",
  );
  const [error, setError] = useState<{
    field?: FieldName;
    message: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // React bubbles submit through the tree; an enclosing form mustn't submit too.
    event.stopPropagation();
    if (hasCategoryNamed(name, categories, exceptId)) {
      setError({ field: "name", message: CATEGORY_DUPLICATE });
      return;
    }
    const limitCents = limit.trim() === "" ? null : parseAmountCents(limit);
    if (limit.trim() !== "" && limitCents === null) {
      setError({ field: "limit", message: "Enter an amount, like 150." });
      return;
    }
    setError(null);
    const input = { name, color, limitCents };
    startTransition(async () => {
      const result = await onSubmit(input);
      if (result.ok) onSaved(result.categoryId, input);
      else setError({ field: result.field, message: result.error });
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field
        label="NAME"
        htmlFor={`${id}-name`}
        error={error?.field === "name" ? error.message : undefined}
      >
        <input
          id={`${id}-name`}
          required
          autoFocus={initial === undefined}
          maxLength={CATEGORY_NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          aria-invalid={error?.field === "name" ? true : undefined}
          className={inputClass}
        />
      </Field>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
          COLOUR
        </legend>
        <div className="-ml-1.5 flex flex-wrap gap-0.5">
          {CATEGORY_COLORS.map((swatch) => (
            <label
              key={swatch}
              className="relative flex size-11 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60"
            >
              <input
                type="radio"
                name={`${id}-color`}
                value={swatch}
                checked={color === swatch}
                onChange={() => setColor(swatch)}
                aria-label={CATEGORY_COLOR_NAMES[swatch]}
                className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0"
              />
              <span
                aria-hidden="true"
                // The category's own colour is data (one of eight), not a theme colour.
                style={{
                  backgroundColor: swatch,
                  boxShadow:
                    color === swatch
                      ? `0 0 0 3px var(--surface), 0 0 0 5px ${swatch}`
                      : undefined,
                }}
                className="pointer-events-none block size-8 rounded-full"
              />
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        label="LIMIT PER PERIOD (€, OPTIONAL)"
        htmlFor={`${id}-limit`}
        error={error?.field === "limit" ? error.message : undefined}
      >
        <input
          id={`${id}-limit`}
          inputMode="decimal"
          placeholder="No limit"
          value={limit}
          onChange={(event) => setLimit(event.target.value)}
          autoComplete="off"
          aria-invalid={error?.field === "limit" ? true : undefined}
          className={inputClass}
        />
      </Field>
      {error && error.field !== "name" && error.field !== "limit" ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
      >
        {submitLabel}
      </button>
      {children}
    </form>
  );
}
