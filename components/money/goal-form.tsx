"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState, useTransition } from "react";

import {
  createGoal,
  deleteGoal,
  restoreGoal,
  updateGoal,
} from "@/app/(app)/money/goals/actions";
import { showMessageToast, showUndoToast } from "@/components/ui/undo-toast";
import { Field, inputClass } from "@/components/ui/field";
import type { IsoDate } from "@/lib/dates/iso-date";
import { formatEurosRounded, parseAmountCents } from "@/lib/money/amount";
import type { CategoryColor } from "@/lib/money/categories";
import { GOAL_NAME_MAX } from "@/lib/money/goals";
import { monthlyNeedCents } from "@/lib/rules/money/goals";
import { callAction } from "@/lib/workouts/call-action";

import { ColorChoice } from "./color-choice";
import { FreshOnReturn } from "./fresh-on-return";
import { SwitchRow } from "./switch-row";

export type GoalFormValues = {
  name: string;
  target: string;
  /** "2027-09", "" = no date */
  targetMonth: string;
  color: CategoryColor;
  onPayday: boolean;
};

type GoalFormProps = {
  /** editing a goal; its money so far in `savedCents` */
  goalId?: string | null;
  savedCents?: number;
  initial: GoalFormValues;
  today: IsoDate;
};

type FieldName = "name" | "target" | "targetMonth" | "alreadySaved";

/** New goal (24d) and editing one. Starts fresh on every visit. */
export function GoalForm(props: GoalFormProps) {
  return (
    <FreshOnReturn>
      <GoalFields {...props} />
    </FreshOnReturn>
  );
}

/** What a month needs to make the date, in whole euros; null without a date or target. */
function monthlyNeed(
  targetCents: number | null,
  savedCents: number,
  targetMonth: string,
  today: IsoDate,
): number | null {
  if (targetCents === null || !/^\d{4}-\d{2}$/.test(targetMonth)) return null;
  return monthlyNeedCents(targetCents, savedCents, `${targetMonth}-01`, today);
}

function GoalFields({
  goalId = null,
  savedCents = 0,
  initial,
  today,
}: GoalFormProps) {
  const id = useId();
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [alreadySaved, setAlreadySaved] = useState("");
  const [error, setError] = useState<{
    field?: string;
    message: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof GoalFormValues>(
    key: K,
    value: GoalFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  const saved =
    goalId === null ? (parseAmountCents(alreadySaved) ?? 0) : savedCents;
  const need = monthlyNeed(
    parseAmountCents(values.target),
    saved,
    values.targetMonth,
    today,
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await callAction(() =>
        goalId
          ? updateGoal(goalId, values)
          : createGoal({ ...values, alreadySaved }),
      );
      if (!result.ok) {
        setError({
          field: "field" in result ? result.field : undefined,
          message: result.error,
        });
        return;
      }
      router.replace("/money/goals");
      if (goalId) showMessageToast("Goal saved");
    });
  }

  function remove() {
    if (!goalId) return;
    setError(null);
    startTransition(async () => {
      const result = await callAction(() => deleteGoal(goalId));
      if (!result.ok) {
        setError({ message: result.error });
        return;
      }
      router.replace("/money/goals");
      showUndoToast(`Deleted: ${values.name.trim()}`, async () => {
        const undone = await restoreGoal(goalId);
        return undone.ok ? undone : { ok: false, undoError: undone.error };
      });
    });
  }

  const fieldError = (field: FieldName) =>
    error?.field === field ? error.message : undefined;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Field label="NAME" htmlFor={`${id}-name`} error={fieldError("name")}>
        <input
          id={`${id}-name`}
          required
          autoFocus={goalId === null}
          maxLength={GOAL_NAME_MAX}
          placeholder="Trip to Japan"
          value={values.name}
          onChange={(event) => set("name", event.target.value)}
          autoComplete="off"
          aria-invalid={fieldError("name") ? true : undefined}
          className={inputClass}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field
          label="TARGET (€)"
          htmlFor={`${id}-target`}
          error={fieldError("target")}
        >
          <input
            id={`${id}-target`}
            required
            inputMode="decimal"
            placeholder="2000"
            value={values.target}
            onChange={(event) => set("target", event.target.value)}
            autoComplete="off"
            aria-invalid={fieldError("target") ? true : undefined}
            className={inputClass}
          />
        </Field>
        <Field
          label="BY (OPTIONAL)"
          htmlFor={`${id}-month`}
          error={fieldError("targetMonth")}
        >
          <input
            id={`${id}-month`}
            type="month"
            min={today.slice(0, 7)}
            value={values.targetMonth}
            onChange={(event) => set("targetMonth", event.target.value)}
            aria-invalid={fieldError("targetMonth") ? true : undefined}
            className={inputClass}
          />
        </Field>
      </div>

      {goalId === null ? (
        <Field
          label="ALREADY SAVED (€)"
          htmlFor={`${id}-saved`}
          error={fieldError("alreadySaved")}
        >
          <input
            id={`${id}-saved`}
            inputMode="decimal"
            placeholder="0"
            value={alreadySaved}
            onChange={(event) => setAlreadySaved(event.target.value)}
            autoComplete="off"
            aria-invalid={fieldError("alreadySaved") ? true : undefined}
            aria-describedby={`${id}-saved-hint`}
            className={inputClass}
          />
          <span
            id={`${id}-saved-hint`}
            className="text-xs text-muted-foreground"
          >
            If you already have some put aside for this.
          </span>
        </Field>
      ) : null}

      {need !== null ? (
        <p className="flex items-baseline justify-between rounded-[14px] bg-surface px-3.5 py-3">
          <span className="text-sm text-muted-foreground">
            To make it on time
          </span>
          <output
            aria-label="To make it on time, per month"
            className="font-display text-[26px] font-extrabold"
          >
            {formatEurosRounded(need)}
            <span className="text-sm font-semibold text-muted-foreground">
              {" "}
              / month
            </span>
          </output>
        </p>
      ) : null}

      <SwitchRow
        label="Share of savings on payday"
        hint="Suggested in “Salary arrived”; you confirm the split"
        checked={values.onPayday}
        onChange={(checked) => set("onPayday", checked)}
      />

      <ColorChoice
        value={values.color}
        onChange={(color) => set("color", color)}
      />

      {error &&
      !["name", "target", "targetMonth", "alreadySaved"].includes(
        error.field ?? "",
      ) ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
      >
        Save goal
      </button>
      {goalId ? (
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="h-12 rounded-button font-semibold text-destructive disabled:opacity-60"
        >
          Delete goal
        </button>
      ) : null}
    </form>
  );
}
