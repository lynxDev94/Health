"use client";

import Link from "next/link";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import { type ReactNode, useActionState, useState } from "react";

import { Column, Columns } from "@/components/layout/columns";
import type { HabitFormState } from "@/app/(app)/habits/actions";
import { CHALLENGE_OPTIONS, NAME_MAX, UNIT_MAX } from "@/lib/habits/constants";
import type { Habit, HabitFrequency, HabitType } from "@/lib/habits/types";
import { cn } from "@/lib/utils";

type HabitFormProps = {
  action: (
    state: HabitFormState,
    formData: FormData,
  ) => Promise<HabitFormState>;
  /** Present when editing; the type is then fixed. */
  habit?: Habit;
  children?: ReactNode;
};

const TYPE_OPTIONS: { value: HabitType; label: string; hint: string }[] = [
  { value: "do", label: "Do it", hint: "Check off" },
  { value: "avoid", label: "Avoid", hint: "Streak unless slip" },
  { value: "amount", label: "Amount", hint: "Steps, water…" },
];

const FREQUENCY_OPTIONS: { value: HabitFrequency; label: string }[] = [
  { value: "daily", label: "Every day" },
  { value: "per_week", label: "× per week" },
  { value: "set_days", label: "Set days" },
];

const WEEKDAYS = [
  { value: 1, short: "M", name: "Monday" },
  { value: 2, short: "T", name: "Tuesday" },
  { value: 3, short: "W", name: "Wednesday" },
  { value: 4, short: "T", name: "Thursday" },
  { value: 5, short: "F", name: "Friday" },
  { value: 6, short: "S", name: "Saturday" },
  { value: 7, short: "S", name: "Sunday" },
] as const;

const inputClass =
  "h-13 w-full rounded-[14px] border border-track bg-surface px-3.5 text-base text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/60";

export function HabitForm({ action, habit, children }: HabitFormProps) {
  const [state, formAction, pending] = useActionState(action, {});
  const [type, setType] = useState<HabitType>(habit?.type ?? "do");
  const [frequency, setFrequency] = useState<HabitFrequency>(
    habit?.frequency ?? "daily",
  );
  const [perWeek, setPerWeek] = useState(habit?.perWeekTarget ?? 2);
  const errors = state.fieldErrors ?? {};
  // React resets the form after each submit; re-fill it with what was sent.
  const sent = state.values;
  const initial = {
    name: sent?.name ?? habit?.name ?? "",
    target: sent ? (sent.target ?? "") : String(habit?.target ?? ""),
    unit: sent ? (sent.unit ?? "") : (habit?.unit ?? ""),
    step: sent ? (sent.step ?? "") : String(habit?.step ?? ""),
    days: sent ? sent.days.map(Number) : (habit?.days ?? []),
    challengeDays: sent
      ? Number(sent.challengeDays) || null
      : (habit?.challengeDays ?? null),
  };
  const isEdit = habit !== undefined;

  return (
    <form action={formAction} className="flex flex-col gap-4.5" noValidate>
      <header className="flex items-center justify-between">
        <Link
          href={habit ? `/habits/${habit.id}` : "/habits"}
          aria-label={habit ? "Back to the habit" : "Back to habits"}
          className="flex size-11 items-center justify-center rounded-full bg-muted"
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </Link>
        <h1 className="font-display text-[28px] font-extrabold tracking-[0.04em]">
          {isEdit ? "EDIT HABIT" : "NEW HABIT"}
        </h1>
        <span className="size-11" aria-hidden="true" />
      </header>

      {/* lg up: what the habit is on the left, how often and Save on the right. */}
      <Columns>
        <Column className="lg:gap-4.5">
          <Field label="NAME" htmlFor="habit-name" error={errors.name}>
            <input
              id="habit-name"
              name="name"
              required
              maxLength={NAME_MAX}
              defaultValue={initial.name}
              autoComplete="off"
              aria-invalid={errors.name ? true : undefined}
              className={inputClass}
            />
          </Field>

          <fieldset className="flex flex-col gap-2" disabled={isEdit}>
            <legend className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
              TYPE{isEdit ? " (FIXED)" : ""}
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {TYPE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    "flex h-22 cursor-pointer flex-col items-start justify-between rounded-2xl p-3 has-[:disabled]:cursor-default has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
                    type === option.value
                      ? "border-2 border-primary bg-muted"
                      : "border border-track bg-surface",
                  )}
                >
                  <input
                    type="radio"
                    name="type"
                    value={option.value}
                    checked={type === option.value}
                    onChange={() => {
                      setType(option.value);
                      if (option.value === "avoid") setFrequency("daily");
                    }}
                    className="sr-only"
                  />
                  <span className="text-sm font-bold">{option.label}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {option.hint}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {/* A disabled fieldset isn't submitted; the edit action still needs the type. */}
          {isEdit ? <input type="hidden" name="type" value={type} /> : null}

          {type === "amount" ? (
            <div className="grid grid-cols-3 gap-2">
              <Field
                label="DAILY TARGET"
                htmlFor="habit-target"
                error={errors.target}
              >
                <input
                  id="habit-target"
                  name="target"
                  inputMode="decimal"
                  defaultValue={initial.target}
                  aria-invalid={errors.target ? true : undefined}
                  className={inputClass}
                />
              </Field>
              <Field label="UNIT" htmlFor="habit-unit" error={errors.unit}>
                <input
                  id="habit-unit"
                  name="unit"
                  maxLength={UNIT_MAX}
                  placeholder="steps"
                  defaultValue={initial.unit}
                  className={inputClass}
                />
              </Field>
              <Field label="+ ADDS" htmlFor="habit-step" error={errors.step}>
                <input
                  id="habit-step"
                  name="step"
                  inputMode="decimal"
                  defaultValue={initial.step}
                  aria-invalid={errors.step ? true : undefined}
                  className={inputClass}
                />
              </Field>
            </div>
          ) : null}
        </Column>
        <Column className="lg:gap-4.5">
          {type === "avoid" ? (
            <input type="hidden" name="frequency" value="daily" />
          ) : (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
                HOW OFTEN
              </legend>
              <div className="grid grid-cols-3 gap-1.5">
                {FREQUENCY_OPTIONS.map((option) => (
                  <PillRadio
                    key={option.value}
                    name="frequency"
                    value={option.value}
                    checked={frequency === option.value}
                    onSelect={() => setFrequency(option.value)}
                  >
                    {option.label}
                  </PillRadio>
                ))}
              </div>
              {frequency === "per_week" ? (
                <PerWeekStepper value={perWeek} onChange={setPerWeek} />
              ) : null}
              {frequency === "set_days" ? (
                <DayToggles defaultDays={initial.days} />
              ) : null}
              <FieldError
                message={
                  errors.frequency ?? errors.perWeekTarget ?? errors.days
                }
              />
            </fieldset>
          )}

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
              CHALLENGE LENGTH (OPTIONAL)
            </legend>
            <ChallengeOptions defaultValue={initial.challengeDays} />
          </fieldset>

          {state.error ? (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="h-13.5 w-full rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground disabled:opacity-60"
          >
            {pending ? "SAVING…" : isEdit ? "SAVE CHANGES" : "CREATE HABIT"}
          </button>
          {children}
        </Column>
      </Columns>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
      >
        {label}
      </label>
      {children}
      <FieldError message={error} />
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

function PillRadio({
  name,
  value,
  checked,
  onSelect,
  defaultChecked,
  children,
  shape = "pill",
}: {
  name: string;
  value: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onSelect?: () => void;
  children: ReactNode;
  shape?: "pill" | "box";
}) {
  return (
    <label
      className={cn(
        "flex h-11 cursor-pointer items-center justify-center border border-track text-[13px] font-semibold text-foreground-soft has-[:checked]:border-transparent has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
        shape === "pill"
          ? "rounded-full has-[:checked]:bg-inverse has-[:checked]:font-bold has-[:checked]:text-inverse-foreground"
          : "rounded-xl has-[:checked]:bg-primary has-[:checked]:font-bold has-[:checked]:text-primary-foreground",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        defaultChecked={defaultChecked}
        onChange={onSelect}
        className="sr-only"
      />
      {children}
    </label>
  );
}

function PerWeekStepper({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-[14px] bg-surface px-2 py-1">
      <input type="hidden" name="perWeekTarget" value={value} />
      <button
        type="button"
        aria-label="Fewer times per week"
        disabled={value <= 1}
        onClick={() => onChange(Math.max(1, value - 1))}
        className="flex size-11 items-center justify-center rounded-full disabled:opacity-40"
      >
        <Minus size={18} aria-hidden="true" />
      </button>
      <span aria-live="polite" className="text-[15px] font-semibold">
        {value}× per week
      </span>
      <button
        type="button"
        aria-label="More times per week"
        disabled={value >= 6}
        onClick={() => onChange(Math.min(6, value + 1))}
        className="flex size-11 items-center justify-center rounded-full disabled:opacity-40"
      >
        <Plus size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

function DayToggles({ defaultDays }: { defaultDays: readonly number[] }) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {WEEKDAYS.map((day) => (
        <label
          key={day.value}
          className="flex h-11 cursor-pointer items-center justify-center rounded-xl border border-track text-sm font-semibold text-foreground-soft has-[:checked]:border-transparent has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60"
        >
          <input
            type="checkbox"
            name="days"
            value={day.value}
            defaultChecked={defaultDays.includes(day.value)}
            aria-label={day.name}
            className="sr-only"
          />
          <span aria-hidden="true">{day.short}</span>
        </label>
      ))}
    </div>
  );
}

function ChallengeOptions({ defaultValue }: { defaultValue: number | null }) {
  const options = [
    { value: "", label: "None" },
    ...CHALLENGE_OPTIONS.map((days) => ({
      value: String(days),
      label: `${days} days`,
    })),
  ];
  // Keep a custom length set elsewhere selectable when editing.
  if (defaultValue && !CHALLENGE_OPTIONS.some((d) => d === defaultValue)) {
    options.push({
      value: String(defaultValue),
      label: `${defaultValue} days`,
    });
  }
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {options.map((option) => (
        <PillRadio
          key={option.value}
          name="challengeDays"
          value={option.value}
          defaultChecked={
            option.value === (defaultValue ? String(defaultValue) : "")
          }
          shape="box"
        >
          {option.label}
        </PillRadio>
      ))}
    </div>
  );
}
