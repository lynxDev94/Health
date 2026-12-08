"use client";

import { useState } from "react";

import { useAction } from "@/components/calendar/use-action";
import { Field, UnitInput, inputClass } from "@/components/ui/field";
import { Sheet } from "@/components/workouts/sheet";
import { logWeighIn } from "@/app/(app)/body/actions";
import { cn } from "@/lib/utils";

/** Same limit as logWeighIn on the server. */
const WEIGH_IN_BACKFILL_DAYS = 365;

// Plain date maths: lib/dates pulls Zod into the client bundle.
const daysBefore = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** "Log weight": opens a sheet with weight, optional waist and the day. */
export function WeighInButton({
  today,
  lastKg,
  label = "Log weight",
  className,
}: {
  today: string;
  lastKg: number | null;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(className)}
      >
        {label}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Log weight"
        subtitle="Weigh in the morning, before breakfast."
      >
        <WeighInForm
          today={today}
          lastKg={lastKg}
          onDone={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}

function WeighInForm({
  today,
  lastKg,
  onDone,
}: {
  today: string;
  lastKg: number | null;
  onDone: () => void;
}) {
  const [weightKg, setWeightKg] = useState(
    lastKg === null ? "" : String(lastKg),
  );
  const [waistCm, setWaistCm] = useState("");
  const [date, setDate] = useState(today);
  const { pending, error, run } = useAction();

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run(() => logWeighIn({ date, weightKg, waistCm }), onDone);
      }}
      className="flex flex-col gap-3"
    >
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="WEIGHT" htmlFor="weigh-in-weight">
          <UnitInput
            id="weigh-in-weight"
            unit="kg"
            inputMode="decimal"
            autoFocus
            value={weightKg}
            onChange={(event) => setWeightKg(event.target.value)}
          />
        </Field>
        <Field label="WAIST (OPTIONAL)" htmlFor="weigh-in-waist">
          <UnitInput
            id="weigh-in-waist"
            unit="cm"
            inputMode="decimal"
            value={waistCm}
            onChange={(event) => setWaistCm(event.target.value)}
          />
        </Field>
      </div>
      <Field label="DAY" htmlFor="weigh-in-date">
        <input
          id="weigh-in-date"
          type="date"
          min={daysBefore(today, WEIGH_IN_BACKFILL_DAYS)}
          max={today}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className={inputClass}
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-13 rounded-button bg-primary font-semibold text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save weight"}
      </button>
    </form>
  );
}
