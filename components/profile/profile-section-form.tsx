"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { cn } from "@/lib/utils";
import { StepShell } from "@/components/onboarding/step-shell";
import { useStepDirty } from "@/components/onboarding/use-step-dirty";
import { Chip, ChipGroup } from "@/components/ui/chip";
import { Field, inputClass, UnitInput } from "@/components/ui/field";
import type { FormState } from "@/lib/forms/fields";
import {
  ACTIVITY_LABELS,
  ALSO_DO,
  ALSO_DO_LABELS,
  DEFICIT_OPTIONS,
  DIRECTION_LABELS,
  EQUIPMENT,
  EQUIPMENT_LABELS,
  GOAL_CONTEXT_MAX,
  INJURIES_MAX,
  KETTLEBELL_SIZES,
  QUALITIES,
  QUALITY_LABELS,
  SEX_LABELS,
  TRAINING_DAY_OPTIONS,
  WEEKDAY_NAMES,
} from "@/lib/profile/options";
import type { Reentry } from "@/lib/profile/onboarding";
import type { ProfileSection } from "@/lib/profile/schema";
import type { GoalProfile } from "@/lib/profile/types";
import {
  ACTIVITY_LEVELS,
  GOAL_DIRECTIONS,
  SEXES,
} from "@/lib/rules/nutrition/types";

type Frame =
  | {
      kind: "onboarding";
      step: number;
      backHref: string | null;
      /** already onboarded, opened from Settings: Close and Save go back there */
      reentry: Reentry | null;
    }
  | { kind: "edit" };

type ProfileSectionFormProps = {
  section: ProfileSection;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  profile: GoalProfile;
  weightKg: number | null;
  /** onboarding's "About you" also asks for the current weight */
  withWeight: boolean;
  frame: Frame;
};

const COPY: Record<ProfileSection, { title: string; subtitle: string }> = {
  about: {
    title: "About you",
    subtitle: "Used to calculate your calorie and protein targets.",
  },
  goal: {
    title: "Your goal",
    subtitle:
      "The coach plans everything around this. You can change it anytime.",
  },
  training: {
    title: "Your training",
    subtitle: "Where and how often you can train.",
  },
  targets: {
    title: "Target settings",
    subtitle: "How fast to lose, and which day you weigh in.",
  },
};

export function ProfileSectionForm({
  section,
  action,
  profile,
  weightKg,
  withWeight,
  frame,
}: ProfileSectionFormProps) {
  const [state, formAction, pending] = useActionState(action, {});
  const { formRef, dirty, markDirty } = useStepDirty();
  const errors = state.fieldErrors ?? {};
  const sent = state.values;
  const text = (key: string, fallback: string | number | null) => {
    const value = sent?.[key];
    if (typeof value === "string") return value;
    return fallback === null ? "" : String(fallback);
  };
  const list = (key: string, fallback: readonly (string | number)[]) => {
    const value = sent?.[key];
    return Array.isArray(value) ? value : fallback.map(String);
  };

  const fields = (
    <SectionFields
      section={section}
      profile={profile}
      weightKg={weightKg}
      withWeight={withWeight}
      errors={errors}
      text={text}
      list={list}
    />
  );
  const { title, subtitle } = COPY[section];

  return (
    <form
      ref={formRef}
      action={formAction}
      // Only an onboarding step asks before leaving; the Body edit page doesn't track it.
      onChange={frame.kind === "onboarding" ? markDirty : undefined}
      noValidate
      // Editing from Body & goals: a single form column (long inputs read badly stretched).
      className={cn(
        "flex flex-col gap-4.5",
        frame.kind === "edit" && "md:max-w-2xl",
      )}
    >
      {frame.kind === "onboarding" ? (
        <StepShell
          step={frame.step}
          backHref={frame.backHref}
          title={title}
          subtitle={subtitle}
          error={state.error}
          submitLabel="CONTINUE"
          pending={pending}
          reentry={frame.reentry}
          dirty={dirty}
        >
          {fields}
        </StepShell>
      ) : (
        <>
          <header className="flex items-center justify-between">
            <Link
              href="/body/edit"
              aria-label="Back"
              className="flex size-11 items-center justify-center rounded-full bg-muted"
            >
              <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
            </Link>
            <h1 className="font-display text-[28px] font-extrabold tracking-[0.04em] uppercase">
              {title}
            </h1>
            <span className="size-11" aria-hidden="true" />
          </header>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
          {fields}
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
            {pending ? "SAVING…" : "SAVE"}
          </button>
        </>
      )}
    </form>
  );
}

type FieldsProps = {
  section: ProfileSection;
  profile: GoalProfile;
  weightKg: number | null;
  withWeight: boolean;
  errors: Partial<Record<string, string>>;
  text: (key: string, fallback: string | number | null) => string;
  list: (key: string, fallback: readonly (string | number)[]) => string[];
};

function SectionFields(props: FieldsProps) {
  switch (props.section) {
    case "about":
      return <AboutFields {...props} />;
    case "goal":
      return <GoalFields {...props} />;
    case "training":
      return <TrainingFields {...props} />;
    case "targets":
      return <TargetFields {...props} />;
  }
}

function AboutFields({
  profile,
  weightKg,
  withWeight,
  errors,
  text,
}: FieldsProps) {
  const sex = text("sex", profile.sex);
  const activity = text("activityLevel", profile.activityLevel);
  return (
    <>
      <ChipGroup legend="SEX" error={errors.sex}>
        {SEXES.map((value) => (
          <Chip
            key={value}
            type="radio"
            name="sex"
            value={value}
            defaultChecked={sex === value}
          >
            {SEX_LABELS[value]}
          </Chip>
        ))}
      </ChipGroup>
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="BIRTH YEAR" htmlFor="birth-year" error={errors.birthYear}>
          <UnitInput
            id="birth-year"
            name="birthYear"
            inputMode="numeric"
            autoComplete="bday-year"
            placeholder="1995"
            defaultValue={text("birthYear", profile.birthYear)}
            aria-invalid={errors.birthYear ? true : undefined}
          />
        </Field>
        <Field label="HEIGHT" htmlFor="height" error={errors.heightCm}>
          <UnitInput
            id="height"
            name="heightCm"
            unit="cm"
            inputMode="decimal"
            defaultValue={text("heightCm", profile.heightCm)}
            aria-invalid={errors.heightCm ? true : undefined}
          />
        </Field>
      </div>
      {withWeight ? (
        <Field label="CURRENT WEIGHT" htmlFor="weight" error={errors.weightKg}>
          <UnitInput
            id="weight"
            name="weightKg"
            unit="kg"
            inputMode="decimal"
            defaultValue={text("weightKg", weightKg)}
            aria-invalid={errors.weightKg ? true : undefined}
          />
        </Field>
      ) : null}
      <ChipGroup
        legend="DAILY ACTIVITY OUTSIDE TRAINING"
        error={errors.activityLevel}
      >
        {ACTIVITY_LEVELS.map((value) => (
          <Chip
            key={value}
            type="radio"
            name="activityLevel"
            value={value}
            defaultChecked={activity === value}
          >
            {ACTIVITY_LABELS[value]}
          </Chip>
        ))}
      </ChipGroup>
    </>
  );
}

function GoalFields({ profile, errors, text, list }: FieldsProps) {
  const direction = text("goalDirection", profile.goalDirection);
  const qualities = list("qualities", profile.qualities);
  return (
    <>
      <ChipGroup legend="DIRECTION" error={errors.goalDirection}>
        {GOAL_DIRECTIONS.map((value) => (
          <Chip
            key={value}
            type="radio"
            name="goalDirection"
            value={value}
            defaultChecked={direction === value}
          >
            {DIRECTION_LABELS[value]}
          </Chip>
        ))}
      </ChipGroup>
      <Field
        label="GOAL WEIGHT"
        htmlFor="goal-weight"
        error={errors.goalWeightKg}
      >
        <UnitInput
          id="goal-weight"
          name="goalWeightKg"
          unit="kg"
          inputMode="decimal"
          defaultValue={text("goalWeightKg", profile.goalWeightKg)}
          aria-invalid={errors.goalWeightKg ? true : undefined}
        />
      </Field>
      <ChipGroup legend="I WANT TO FEEL" error={errors.qualities}>
        {QUALITIES.map((value) => (
          <Chip
            key={value}
            type="checkbox"
            name="qualities"
            value={value}
            defaultChecked={qualities.includes(value)}
          >
            {QUALITY_LABELS[value]}
          </Chip>
        ))}
      </ChipGroup>
      <Field
        label="ANYTHING THE COACH SHOULD KNOW?"
        htmlFor="goal-context"
        error={errors.goalContext}
      >
        <textarea
          id="goal-context"
          name="goalContext"
          rows={3}
          maxLength={GOAL_CONTEXT_MAX}
          defaultValue={text("goalContext", profile.goalContext)}
          placeholder="e.g. heavier legs, want to move lighter"
          className={`${inputClass} h-auto resize-none py-3 text-[15px] leading-snug`}
        />
      </Field>
    </>
  );
}

function TrainingFields({ profile, errors, text, list }: FieldsProps) {
  const days = text("trainingDays", profile.trainingDays);
  const equipment = list("equipment", profile.equipment);
  const bells = list("kettlebellKg", profile.kettlebellKg);
  const alsoDo = list("alsoDo", profile.alsoDo);
  const [hasKettlebells, setHasKettlebells] = useState(
    equipment.includes("kettlebells"),
  );
  return (
    <>
      <ChipGroup legend="DAYS PER WEEK" error={errors.trainingDays}>
        {TRAINING_DAY_OPTIONS.map((value) => (
          <Chip
            key={value}
            type="radio"
            name="trainingDays"
            value={String(value)}
            defaultChecked={days === String(value)}
            className="w-13 px-0"
          >
            {value}
          </Chip>
        ))}
      </ChipGroup>
      <ChipGroup legend="EQUIPMENT I HAVE" error={errors.equipment}>
        {EQUIPMENT.map((value) => (
          <Chip
            key={value}
            type="checkbox"
            name="equipment"
            value={value}
            defaultChecked={equipment.includes(value)}
            onChange={
              value === "kettlebells"
                ? (checked) => setHasKettlebells(checked)
                : undefined
            }
          >
            {EQUIPMENT_LABELS[value]}
          </Chip>
        ))}
      </ChipGroup>
      {hasKettlebells ? (
        <ChipGroup legend="MY KETTLEBELLS (KG)" error={errors.kettlebellKg}>
          {KETTLEBELL_SIZES.map((kg) => (
            <Chip
              key={kg}
              type="checkbox"
              name="kettlebellKg"
              value={String(kg)}
              defaultChecked={bells.includes(String(kg))}
              className="w-13 px-0"
            >
              {kg}
            </Chip>
          ))}
        </ChipGroup>
      ) : null}
      <ChipGroup legend="I ALSO DO" error={errors.alsoDo}>
        {ALSO_DO.map((value) => (
          <Chip
            key={value}
            type="checkbox"
            name="alsoDo"
            value={value}
            defaultChecked={alsoDo.includes(value)}
          >
            {ALSO_DO_LABELS[value]}
          </Chip>
        ))}
      </ChipGroup>
      <Field
        label="INJURIES OR PAIN (OPTIONAL)"
        htmlFor="injuries"
        error={errors.injuries}
      >
        <input
          id="injuries"
          name="injuries"
          maxLength={INJURIES_MAX}
          defaultValue={text("injuries", profile.injuries)}
          autoComplete="off"
          className={inputClass}
        />
      </Field>
    </>
  );
}

function TargetFields({ profile, errors, text }: FieldsProps) {
  const deficit = text("deficitKcal", profile.deficitKcal);
  const weekday = text("weighInWeekday", profile.weighInWeekday);
  return (
    <>
      {profile.goalDirection === "lose" ? (
        <ChipGroup legend="DAILY DEFICIT (KCAL)" error={errors.deficitKcal}>
          {DEFICIT_OPTIONS.map((value) => (
            <Chip
              key={value}
              type="radio"
              name="deficitKcal"
              value={String(value)}
              defaultChecked={deficit === String(value)}
            >
              {value}
            </Chip>
          ))}
        </ChipGroup>
      ) : (
        <input type="hidden" name="deficitKcal" value={deficit} />
      )}
      <ChipGroup legend="WEIGH-IN DAY" error={errors.weighInWeekday}>
        {WEEKDAY_NAMES.map((name, i) => (
          <Chip
            key={name}
            type="radio"
            name="weighInWeekday"
            value={String(i + 1)}
            defaultChecked={weekday === String(i + 1)}
          >
            {name.slice(0, 3)}
          </Chip>
        ))}
      </ChipGroup>
    </>
  );
}
