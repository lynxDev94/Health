"use client";

import { useId, useRef } from "react";

import { openDatePicker } from "@/components/life/open-date-picker";
import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";
import { whenLabel } from "@/lib/money/format";
import { cn } from "@/lib/utils";

import { MoneyLabel } from "./money-header";
import { pillClass } from "./pill";

/**
 * When / Date (23a, 23b): Today, Yesterday, or a picked earlier day, within `min`–`max`
 * (max defaults to today; a chip outside them is disabled).
 */
export function DayChips({
  label,
  value,
  today,
  onChange,
  todaySuffix,
  error,
  min,
  max = today,
}: {
  label: string;
  value: IsoDate;
  today: IsoDate;
  onChange: (date: IsoDate) => void;
  /** "· 5 Jan" after Today (23b) */
  todaySuffix?: string;
  error?: string;
  min?: IsoDate;
  max?: IsoDate;
}) {
  const id = useId();
  const allowed = (date: IsoDate) =>
    date <= max && (min === undefined || date >= min);
  const input = useRef<HTMLInputElement>(null);
  const yesterday = addDays(today, -1);
  const picked = value !== today && value !== yesterday;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2">
        <MoneyLabel>{label}</MoneyLabel>
      </legend>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={value === today}
          disabled={!allowed(today)}
          onClick={() => onChange(today)}
          className={cn(pillClass(value === today), "disabled:opacity-40")}
        >
          Today{todaySuffix ? ` · ${todaySuffix}` : ""}
        </button>
        <button
          type="button"
          aria-pressed={value === yesterday}
          disabled={!allowed(yesterday)}
          onClick={() => onChange(yesterday)}
          className={cn(pillClass(value === yesterday), "disabled:opacity-40")}
        >
          Yesterday
        </button>
        <button
          type="button"
          aria-pressed={picked}
          aria-controls={id}
          onClick={() => openDatePicker(input.current)}
          className={pillClass(picked)}
        >
          {picked ? whenLabel(value, today) : "Pick date"}
        </button>
        <input
          ref={input}
          id={id}
          type="date"
          aria-label={`${label}: pick a date`}
          min={min}
          max={max}
          value={value}
          onChange={(event) => {
            if (event.target.value) onChange(event.target.value);
          }}
          // Opened by "Pick date"; kept in the tab order for keyboards.
          className="sr-only focus:not-sr-only focus:h-11 focus:rounded-[14px] focus:border focus:border-track focus:bg-surface focus:px-3"
        />
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </fieldset>
  );
}
