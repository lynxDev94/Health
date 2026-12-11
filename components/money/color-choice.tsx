"use client";

import { useId } from "react";

import {
  CATEGORY_COLOR_NAMES,
  CATEGORY_COLORS,
  type CategoryColor,
} from "@/lib/money/categories";

/** The eight-colour palette as radio swatches (23d categories, 24d goals). */
export function ColorChoice({
  value,
  onChange,
}: {
  value: CategoryColor;
  onChange: (color: CategoryColor) => void;
}) {
  const id = useId();
  return (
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
              checked={value === swatch}
              onChange={() => onChange(swatch)}
              aria-label={CATEGORY_COLOR_NAMES[swatch]}
              className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0"
            />
            <span
              aria-hidden="true"
              // The colour is the user's data (one of eight), not a theme colour.
              style={{
                backgroundColor: swatch,
                boxShadow:
                  value === swatch
                    ? `0 0 0 3px var(--surface), 0 0 0 5px ${swatch}`
                    : undefined,
              }}
              className="pointer-events-none block size-8 rounded-full"
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
