"use client";

import { cn } from "@/lib/utils";

const VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

type RpePickerProps = {
  value: number | null;
  onChange: (rpe: number) => void;
};

export function RpePicker({ value, onChange }: RpePickerProps) {
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-2.5 flex w-full justify-between text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
        <span>HOW HARD WAS IT?</span>
        <span className="tracking-normal">RPE</span>
      </legend>
      <div className="grid grid-cols-10 gap-1">
        {VALUES.map((rpe) => (
          <button
            key={rpe}
            type="button"
            onClick={() => onChange(rpe)}
            aria-pressed={value === rpe}
            aria-label={`RPE ${rpe}`}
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
    </fieldset>
  );
}
