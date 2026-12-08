"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { saveTargets } from "@/app/(app)/calendar/actions";
import type { TargetsInput } from "@/lib/planning/schema";

import { useAction } from "./use-action";

type Values = Omit<TargetsInput, "programId">;

const FIELDS: {
  key: keyof Values;
  label: string;
  max: number;
  step: number;
}[] = [
  { key: "strength", label: "Strength sessions", max: 14, step: 1 },
  { key: "conditioning", label: "Conditioning sessions", max: 14, step: 1 },
  { key: "mobility", label: "Mobility sessions", max: 14, step: 1 },
  { key: "load", label: "Weekly load", max: 10_000, step: 25 },
  { key: "push", label: "Push", max: 7, step: 1 },
  { key: "pull", label: "Pull", max: 7, step: 1 },
  { key: "squat", label: "Squat", max: 7, step: 1 },
  { key: "hinge", label: "Hinge", max: 7, step: 1 },
];

export function TargetsForm({
  programId,
  initial,
}: {
  programId: string;
  initial: Values;
}) {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(false);
  const { pending, error, run } = useAction();

  const change = (key: keyof Values, delta: number, max: number) => {
    setSaved(false);
    setValues((v) => ({
      ...v,
      [key]: Math.min(max, Math.max(0, v[key] + delta)),
    }));
  };

  return (
    <section
      aria-labelledby="targets-heading"
      className="flex flex-col gap-2 rounded-[18px] bg-surface p-3.5"
    >
      <h2
        id="targets-heading"
        className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground"
      >
        WEEKLY TARGETS
      </h2>
      <ul className="flex flex-col">
        {FIELDS.map(({ key, label, max, step }) => (
          <li
            key={key}
            className="flex items-center justify-between gap-3 border-b border-border py-1 last:border-b-0"
          >
            <span className="text-sm">{label}</span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                aria-label={`Fewer: ${label}`}
                onClick={() => change(key, -step, max)}
                className="flex size-11 items-center justify-center rounded-full border border-track"
              >
                <Minus size={16} aria-hidden="true" />
              </button>
              <output
                aria-label={label}
                className="w-12 text-center font-display text-xl font-extrabold"
              >
                {values[key]}
              </output>
              <button
                type="button"
                aria-label={`More: ${label}`}
                onClick={() => change(key, step, max)}
                className="flex size-11 items-center justify-center rounded-full border border-track"
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </span>
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          run(
            () => saveTargets({ programId, ...values }),
            () => setSaved(true),
          )
        }
        className="h-12 rounded-button bg-inverse text-sm font-bold text-inverse-foreground disabled:opacity-50"
      >
        {pending ? "Saving…" : saved ? "Saved" : "Save targets"}
      </button>
    </section>
  );
}
