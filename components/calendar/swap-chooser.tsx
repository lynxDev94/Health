"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { SWAP_REASON_LABELS } from "@/lib/planning/constants";
import {
  type RoutineOption,
  SWAP_MINUTES,
  type SwapOption,
  defaultSwapMinutes,
  swapOptions,
} from "@/lib/rules/planning/swap-options";
import {
  SWAP_REASONS,
  type SwapReason,
} from "@/lib/rules/planning/swap-verdict";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";
import { TYPE_DOT } from "@/lib/planning/type-styles";
import { cn } from "@/lib/utils";

type SwapChooserProps = {
  date: string;
  routines: RoutineOption[];
  plannedRoutineId: string | null;
  plannedMinutes: number | null;
  /** next rest day this week, for "Move it" */
  moveTo: { date: string; weekday: string } | null;
  isRestDay: boolean;
  initial: {
    option: string | null;
    reason: SwapReason | null;
    minutes: number | null;
  };
};

function subtitle(
  option: SwapOption,
  moveTo: SwapChooserProps["moveTo"],
): string {
  switch (option.kind) {
    case "routine":
      return `${SESSION_LABELS[option.type]} · ${option.exerciseCount} exercise${option.exerciseCount === 1 ? "" : "s"}`;
    case "type":
      return option.type === "youtube"
        ? "A follow-along video"
        : "Timer session";
    case "move":
      return `Rest today, train ${moveTo?.weekday ?? "later"}`;
    case "rest":
      return "Take the day off";
  }
}

function dotType(option: SwapOption): SessionType | null {
  return option.kind === "routine" || option.kind === "type"
    ? option.type
    : null;
}

/** 07a: why, what instead, and how long; then "Check plan" opens the verdict. */
export function SwapChooser(props: SwapChooserProps) {
  const router = useRouter();
  const [reason, setReason] = useState<SwapReason | null>(props.initial.reason);
  const [option, setOption] = useState<string | null>(props.initial.option);
  const [minutes, setMinutes] = useState<number>(
    props.initial.minutes ??
      defaultSwapMinutes(props.initial.reason, props.plannedMinutes),
  );

  const options = swapOptions({
    routines: props.routines,
    reason,
    nextRestDate: props.isRestDay ? null : (props.moveTo?.date ?? null),
    plannedRoutineId: props.plannedRoutineId,
  }).filter((o) => !(props.isRestDay && o.kind === "rest"));
  const chosen = options.find((o) => o.key === option) ?? null;
  const needsMinutes = chosen?.kind === "routine" || chosen?.kind === "type";

  const pickReason = (next: SwapReason) => {
    const value = reason === next ? null : next;
    setReason(value);
    if (value === "short_on_time") setMinutes(defaultSwapMinutes(value, null));
  };

  const check = () => {
    if (!chosen) return;
    const params = new URLSearchParams({
      option: chosen.key,
      minutes: String(minutes),
    });
    if (reason) params.set("reason", reason);
    router.push(`/calendar/swap/${props.date}/verdict?${params.toString()}`);
  };

  const chip = (active: boolean) =>
    cn(
      "min-h-11 rounded-full border px-3.5 text-[13px] font-semibold",
      active
        ? "border-inverse bg-inverse text-inverse-foreground"
        : "border-track",
    );

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
          WHY?
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {SWAP_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={reason === r}
              onClick={() => pickReason(r)}
              className={chip(reason === r)}
            >
              {SWAP_REASON_LABELS[r]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
          INSTEAD, DO
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {options.map((o) => {
            const type = dotType(o);
            return (
              <label
                key={o.key}
                className={cn(
                  "flex min-h-16 cursor-pointer flex-col gap-1 rounded-2xl border p-3 has-[:checked]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  "border-track bg-surface",
                )}
              >
                <input
                  type="radio"
                  name="option"
                  value={o.key}
                  checked={option === o.key}
                  onChange={() => setOption(o.key)}
                  className="sr-only"
                />
                <span className="flex items-center gap-2 text-sm font-bold">
                  {type ? (
                    <span
                      aria-hidden="true"
                      className={cn("size-2.5 rounded-full", TYPE_DOT[type])}
                    />
                  ) : null}
                  {o.label}
                </span>
                <span className="text-xs text-muted-foreground">
                  {subtitle(o, props.moveTo)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {needsMinutes ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
            TIME I HAVE
          </legend>
          <div className="grid grid-cols-4 gap-1.5">
            {SWAP_MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={minutes === m}
                onClick={() => setMinutes(m)}
                className={chip(minutes === m)}
              >
                {m} min
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <button
        type="button"
        disabled={!chosen}
        onClick={check}
        className="h-13 rounded-button bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
      >
        CHECK PLAN
      </button>
    </div>
  );
}
