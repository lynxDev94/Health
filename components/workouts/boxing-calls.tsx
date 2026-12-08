"use client";

import { useId } from "react";

import { nextPace } from "@/lib/rules/boxing/cues";
import {
  type Call,
  type CallPace,
  type SessionPlan,
  shownCall,
} from "@/lib/rules/boxing/select";
import { themeById } from "@/lib/rules/boxing/themes";
import { LEVELS, type Level } from "@/lib/rules/boxing/types";
import { cn } from "@/lib/utils";

const LEVEL_LABELS: Record<Level, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

/** Setup: the user's level and the round themes it gives. */
export function BoxingSetup({
  level,
  onLevel,
  plan,
}: {
  level: Level;
  onLevel: (level: Level) => void;
  plan: SessionPlan;
}) {
  const headingId = useId();
  return (
    <section className="flex flex-col gap-2.5 rounded-2xl bg-surface p-4">
      <div
        role="group"
        aria-label="Boxing level"
        className="grid grid-cols-3 gap-1.5"
      >
        {LEVELS.map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={l === level}
            onClick={() => onLevel(l)}
            className={cn(
              "h-11 rounded-xl border text-xs font-semibold",
              l === level
                ? "border-primary bg-primary text-primary-foreground"
                : "border-track text-foreground-soft",
            )}
          >
            {LEVEL_LABELS[l]}
          </button>
        ))}
      </div>
      <h2
        id={headingId}
        className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
      >
        Round themes
      </h2>
      <ol aria-labelledby={headingId} className="flex flex-col gap-1 text-sm">
        {plan.themes.map((id, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="w-5 text-right text-muted-foreground tabular-nums">
              {i + 1}
            </span>
            <span className="font-semibold">{themeById(id).name}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** During a work round: the round's theme, the combo just called and time to the next. */
export function CallCard({
  call,
  untilNextMs,
  paceMs,
}: {
  call: Call;
  /** null when no further call comes this round */
  untilNextMs: number | null;
  paceMs: number;
}) {
  return (
    <div className="rounded-2xl bg-surface px-4 py-3 lg:px-6 lg:py-5">
      <span className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase lg:text-[13px]">
        {call.theme.name}
      </span>
      <p className="mt-1 font-display text-[28px] leading-tight font-extrabold tabular-nums md:text-[40px] lg:text-[64px]">
        {call.kind === "combo" ? shownCall(call.combo) : "Get set"}
      </p>
      <div className="mt-2.5 h-1 rounded-full bg-track">
        {untilNextMs !== null ? (
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-200 ease-linear"
            style={{ width: `${(1 - untilNextMs / paceMs) * 100}%` }}
          />
        ) : null}
      </div>
    </div>
  );
}

/** During rest: what the next round works on. */
export function NextRoundCard({ name }: { name: string }) {
  return (
    <div className="rounded-2xl bg-surface px-4 py-3">
      <span className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        Next round
      </span>
      <p className="mt-1 text-[17px] font-semibold lg:text-2xl">{name}</p>
    </div>
  );
}

/** Seconds between combo calls; tapping moves to the next pace. */
export function PaceButton({
  pace,
  onChange,
}: {
  pace: CallPace;
  onChange: (pace: CallPace) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(nextPace(pace))}
      aria-label={`Combo every ${pace} seconds. Change`}
      className="h-11 rounded-xl border border-track text-xs font-semibold text-foreground-soft"
    >
      Every {pace} s
    </button>
  );
}
