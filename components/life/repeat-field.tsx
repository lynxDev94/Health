"use client";

import { useId } from "react";

import { WEEKDAY_SHORT } from "@/lib/life/repeat-label";
import type { RepeatRule } from "@/lib/rules/gtd/recurrence";
import { cn } from "@/lib/utils";

type Kind = RepeatRule["kind"] | "never";

const KIND_LABELS: Record<Kind, string> = {
  never: "Never",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  after_completion: "Every N days after done",
};

/** ISO weekday (1 = Monday) and day of month of a date, or of today. */
function dayParts(anchor: string | null): {
  weekday: number;
  monthDay: number;
} {
  const date = anchor ? new Date(`${anchor}T12:00:00Z`) : new Date();
  const weekday = anchor ? date.getUTCDay() : date.getDay();
  return {
    weekday: weekday === 0 ? 7 : weekday,
    monthDay: anchor ? date.getUTCDate() : date.getDate(),
  };
}

/**
 * The task sheet's Repeat row (19c): Never, Daily, Weekly on chosen days, Monthly on
 * day N, or every N days after it's done. A new rule starts from the task's date.
 */
export function RepeatField({
  value,
  anchor,
  rowClass,
  inputClass,
  onChange,
}: {
  value: RepeatRule | null;
  /** the task's due or show-from day, for sensible defaults */
  anchor: string | null;
  rowClass: string;
  inputClass: string;
  onChange: (rule: RepeatRule | null) => void;
}) {
  const ids = useId();
  const kind: Kind = value?.kind ?? "never";

  function pick(next: Kind) {
    const { weekday, monthDay } = dayParts(anchor);
    if (next === "never") onChange(null);
    else if (next === "daily") onChange({ kind: "daily" });
    else if (next === "weekly")
      onChange({ kind: "weekly", weekdays: [weekday] });
    else if (next === "monthly") onChange({ kind: "monthly", monthDay });
    else onChange({ kind: "after_completion", everyDays: 7 });
  }

  return (
    <>
      <div className={rowClass}>
        <label
          htmlFor={`${ids}-kind`}
          className="shrink-0 text-[15px] font-semibold"
        >
          Repeat
        </label>
        <select
          id={`${ids}-kind`}
          value={kind}
          onChange={(event) => pick(event.target.value as Kind)}
          className={inputClass}
        >
          {(Object.keys(KIND_LABELS) as Kind[]).map((option) => (
            <option key={option} value={option}>
              {KIND_LABELS[option]}
            </option>
          ))}
        </select>
      </div>

      {value?.kind === "weekly" ? (
        <fieldset className="flex flex-col gap-2 px-2 py-3">
          <legend className="sr-only">Repeat on</legend>
          <div className="grid grid-cols-7 gap-0.5">
            {WEEKDAY_SHORT.map((label, index) => {
              const day = index + 1;
              const on = value.weekdays.includes(day);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  // Keep at least one day: a weekly rule needs one.
                  onClick={() => {
                    const weekdays = on
                      ? value.weekdays.filter((d) => d !== day)
                      : [...value.weekdays, day].sort((a, b) => a - b);
                    if (weekdays.length > 0)
                      onChange({ kind: "weekly", weekdays });
                  }}
                  className={cn(
                    "flex h-11 items-center justify-center rounded-cell text-[13px] font-bold",
                    on
                      ? "bg-primary text-primary-foreground"
                      : "border border-track text-muted-foreground",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {value?.kind === "monthly" ? (
        <NumberRow
          id={`${ids}-month-day`}
          label="Day of month"
          hint="31 means the last day in shorter months."
          value={value.monthDay}
          min={1}
          max={31}
          rowClass={rowClass}
          inputClass={inputClass}
          onChange={(monthDay) => onChange({ kind: "monthly", monthDay })}
        />
      ) : null}

      {value?.kind === "after_completion" ? (
        <NumberRow
          id={`${ids}-every`}
          label="Days after done"
          value={value.everyDays}
          min={1}
          max={365}
          rowClass={rowClass}
          inputClass={inputClass}
          onChange={(everyDays) =>
            onChange({ kind: "after_completion", everyDays })
          }
        />
      ) : null}
    </>
  );
}

function NumberRow({
  id,
  label,
  hint,
  value,
  min,
  max,
  rowClass,
  inputClass,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  rowClass: string;
  inputClass: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex flex-col">
      <div className={rowClass}>
        <label htmlFor={id} className="shrink-0 text-[15px] font-semibold">
          {label}
        </label>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={Number.isNaN(value) ? "" : value}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => onChange(event.target.valueAsNumber)}
          className={cn(inputClass, "text-base")}
        />
      </div>
      {hint ? (
        <p
          id={`${id}-hint`}
          className="px-3.5 pb-3 text-xs text-muted-foreground"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}
