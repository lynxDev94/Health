"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { GRAMS_STEP } from "@/lib/food/constants";
import { formatNumber } from "@/lib/format-number";

/** − 150 g + ; tap the number to type. */
export function GramsStepper({
  name,
  grams,
  onChange,
  disabled,
}: {
  name: string;
  grams: number;
  onChange: (grams: number) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const value = Number(draft.replace(",", "."));
    if (Number.isFinite(value) && value > 0)
      onChange(Math.min(5000, Math.round(value * 10) / 10));
    setDraft(null);
  };
  const less = grams > GRAMS_STEP ? grams - GRAMS_STEP : 1;
  return (
    <div className="flex shrink-0 items-center rounded-xl border border-track">
      <button
        type="button"
        aria-label={`Less ${name}`}
        disabled={disabled || grams <= 1}
        onClick={() => onChange(Math.round(less * 10) / 10)}
        className="flex size-11 items-center justify-center disabled:opacity-40"
      >
        <Minus size={16} aria-hidden="true" />
      </button>
      <input
        aria-label={`Grams of ${name}`}
        inputMode="decimal"
        disabled={disabled}
        value={draft ?? `${formatNumber(grams)} g`}
        onFocus={() => setDraft(String(grams))}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="h-11 w-16 bg-transparent text-center text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
      />
      <button
        type="button"
        aria-label={`More ${name}`}
        disabled={disabled || grams >= 5000}
        onClick={() => onChange(Math.min(5000, grams + GRAMS_STEP))}
        className="flex size-11 items-center justify-center disabled:opacity-40"
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
