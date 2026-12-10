"use client";

import {
  type FormEvent,
  type ReactNode,
  useId,
  useState,
  useTransition,
} from "react";

import type { AreaResult } from "@/app/(app)/life/projects/actions";
import { Field, inputClass } from "@/components/ui/field";
import {
  AREA_COLOR_NAMES,
  AREA_COLORS,
  AREA_DUPLICATE,
  AREA_NAME_MAX,
  type AreaColor,
  hasAreaNamed,
} from "@/lib/life/areas";
import { cn } from "@/lib/utils";

type AreaFormProps = {
  initial?: { name: string; color: AreaColor };
  /** the other areas, to catch a duplicate name before saving */
  areas: readonly { id: string; name: string; color?: string }[];
  exceptId?: string;
  submitLabel: string;
  onSubmit: (input: { name: string; color: AreaColor }) => Promise<AreaResult>;
  onSaved: (areaId: string) => void;
  hint?: ReactNode;
  children?: ReactNode;
};

/** Name and colour of an area (21b; also the edit sheet in 21c). */
export function AreaForm({
  initial,
  areas,
  exceptId,
  submitLabel,
  onSubmit,
  onSaved,
  hint,
  children,
}: AreaFormProps) {
  const id = useId();
  const [color, setColor] = useState<AreaColor>(
    initial?.color ?? firstFreeColor(areas),
  );
  const [error, setError] = useState<{
    field?: "name" | "color";
    message: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  // Controlled: a form action resets uncontrolled fields, and a refused name must stay.
  const [name, setName] = useState(initial?.name ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasAreaNamed(name, areas, exceptId)) {
      setError({ field: "name", message: AREA_DUPLICATE });
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await onSubmit({ name, color });
      if (result.ok) onSaved(result.areaId);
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
          name="name"
          required
          // A new area starts at its name; editing opens on the whole sheet (Move, Delete).
          autoFocus={initial === undefined}
          maxLength={AREA_NAME_MAX}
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
          {AREA_COLORS.map((swatch) => (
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
                aria-label={AREA_COLOR_NAMES[swatch]}
                className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0"
              />
              <span
                aria-hidden="true"
                // The area's own colour is data (one of eight), not a theme colour.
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
      {hint ? (
        <p className="text-[12px] text-muted-foreground">{hint}</p>
      ) : null}
      {error && error.field !== "name" ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className={cn(
          "h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60",
        )}
      >
        {submitLabel}
      </button>
      {children}
    </form>
  );
}

/** A new area starts with a colour no other area uses, when one is left. */
function firstFreeColor(areas: readonly { color?: string }[]): AreaColor {
  const used = new Set(areas.map((area) => area.color));
  return AREA_COLORS.find((color) => !used.has(color)) ?? AREA_COLORS[0];
}
