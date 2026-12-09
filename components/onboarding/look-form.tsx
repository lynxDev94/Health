"use client";

import { useActionState, useState } from "react";

import { Chip, ChipGroup } from "@/components/ui/chip";
import type { FormState } from "@/lib/forms/fields";
import { formatNumber } from "@/lib/format-number";
import { ACCENTS, type Accent, type ColorMode } from "@/lib/theme/accents";
import { cn } from "@/lib/utils";

import { type Reentry, StepShell } from "./step-shell";

const ACCENT_NAMES: Record<Accent, string> = {
  ember: "Ember",
  volt: "Volt",
  gold: "Gold",
  ice: "Ice",
};

const MODE_LABELS: Record<ColorMode, string> = {
  dark: "Dark",
  light: "Light",
  system: "Match phone",
};

export type StartingTargets = {
  kcal: number;
  proteinG: number;
  trainingDays: number;
  paceText: string;
};

export function LookForm({
  action,
  accent: savedAccent,
  colorMode,
  targets,
  backHref,
  reentry,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  accent: Accent;
  colorMode: ColorMode;
  targets: StartingTargets | null;
  backHref: string;
  reentry: Reentry | null;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  // Preview the picked accent on this screen before it's saved.
  const [accent, setAccent] = useState<Accent>(savedAccent);
  const [dirty, setDirty] = useState(false);
  const errors = state.fieldErrors ?? {};

  return (
    <form
      action={formAction}
      onChange={() => setDirty(true)}
      noValidate
      data-accent={accent}
    >
      <StepShell
        step={4}
        backHref={backHref}
        reentry={reentry}
        dirty={dirty}
        title="Pick your look"
        subtitle="Your partner can pick their own."
        error={state.error}
        submitLabel="START"
        pending={pending}
      >
        <fieldset>
          <legend className="sr-only">Accent colour</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {ACCENTS.map((value) => (
              <label
                key={value}
                data-accent={value}
                className={cn(
                  "flex h-23 cursor-pointer flex-col items-start justify-between rounded-2xl bg-surface p-3 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
                  accent === value
                    ? "border-2 border-primary"
                    : "border border-track",
                )}
              >
                <input
                  type="radio"
                  name="accent"
                  value={value}
                  checked={accent === value}
                  onChange={() => setAccent(value)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className="h-7.5 w-full rounded-lg bg-primary"
                />
                <span className="text-sm font-bold">{ACCENT_NAMES[value]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <ChipGroup legend="MODE" error={errors.colorMode}>
          {(Object.keys(MODE_LABELS) as ColorMode[]).map((value) => (
            <Chip
              key={value}
              type="radio"
              name="colorMode"
              value={value}
              defaultChecked={colorMode === value}
            >
              {MODE_LABELS[value]}
            </Chip>
          ))}
        </ChipGroup>
        {targets ? <TargetsCard targets={targets} /> : null}
      </StepShell>
    </form>
  );
}

function TargetsCard({ targets }: { targets: StartingTargets }) {
  return (
    <section
      aria-labelledby="starting-targets"
      className="flex flex-col gap-2.5 rounded-[18px] bg-surface p-4"
    >
      <h2
        id="starting-targets"
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
      >
        YOUR STARTING TARGETS
      </h2>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <div className="font-display text-[28px] font-extrabold">
            {formatNumber(targets.kcal)}
          </div>
          <div className="text-xs text-muted-foreground">kcal / day</div>
        </div>
        <div>
          <div className="font-display text-[28px] font-extrabold text-primary-text">
            {targets.proteinG} g
          </div>
          <div className="text-xs text-muted-foreground">protein / day</div>
        </div>
        <div>
          <div className="font-display text-[28px] font-extrabold">
            {targets.trainingDays}×
          </div>
          <div className="text-xs text-muted-foreground">sessions / week</div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{targets.paceText}</p>
    </section>
  );
}
