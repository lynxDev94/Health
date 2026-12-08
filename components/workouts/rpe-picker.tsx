"use client";

import { EFFORT_BANDS, effortText } from "@/lib/workouts/effort";
import { cn } from "@/lib/utils";

const VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

type RpePickerProps = {
  value: number | null;
  onChange: (rpe: number) => void;
};

/** "How hard was it? 1–10" with the scale spelled out (the RPE behind session load). */
export function RpePicker({ value, onChange }: RpePickerProps) {
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-2.5 flex w-full justify-between text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
        <span>HOW HARD WAS IT?</span>
        <span className="tracking-normal">1–10</span>
      </legend>
      <div className="grid grid-cols-10 gap-1">
        {VALUES.map((rpe) => (
          <button
            key={rpe}
            type="button"
            onClick={() => onChange(rpe)}
            aria-pressed={value === rpe}
            aria-label={`${rpe} of 10`}
            className={cn(
              "h-11 rounded-cell text-[13px] font-semibold",
              value === rpe
                ? "bg-primary font-extrabold text-primary-foreground"
                : "bg-muted text-muted-foreground",
            )}
          >
            {rpe}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="min-h-5 text-sm font-semibold">
        {value === null ? null : effortText(value)}
      </p>
      <ul className="grid grid-cols-5 gap-1 text-center text-[11px] leading-tight text-muted-foreground">
        {EFFORT_BANDS.map((band) => (
          <li key={band.from}>
            <span className="block font-semibold">
              {band.from}–{band.to}
            </span>
            {band.label}
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
