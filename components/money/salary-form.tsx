"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState, useTransition } from "react";

import {
  deletePeriod,
  type PeriodResult,
  startPeriod,
  updatePeriod,
} from "@/app/(app)/money/actions";
import { showMessageToast, showUndoToast } from "@/components/ui/undo-toast";
import type { IsoDate } from "@/lib/dates/iso-date";
import {
  amountInputValue,
  formatEuros,
  formatEurosRounded,
  parseAmountCents,
} from "@/lib/money/amount";
import { formatShortDate } from "@/lib/money/format";
import type { SplitRow } from "@/lib/money/goal-view";
import { SPLIT_STEP_CENTS } from "@/lib/rules/money/goals";
import { cn } from "@/lib/utils";

import { DayChips } from "./day-chips";
import { FreshOnReturn } from "./fresh-on-return";
import { MoneyLabel } from "./money-header";
import { ColorDot, Stepper } from "./pill";
import { undoPeriodDelete } from "./undo-period";

/** Savings move in €50 steps. */
const SAVINGS_STEP_CENTS = 5000;

type Failure = Exclude<PeriodResult, { ok: true }>;

type SalaryFormProps = {
  lastSalaryCents: number;
  firstTime: boolean;
  usualSavingsCents: number;
  /** what the current period ends with; null before the first period */
  previousLeftCents: number | null;
  today: IsoDate;
  /** editing a salary from History (its amount comes in `lastSalaryCents`) */
  existing?: SalaryDraft;
  /** the goals' rows in "Put aside this time", with what they get */
  goals: readonly SplitRow[];
};

export type SalaryDraft = {
  periodId: string;
  savingsCents: number;
  startDate: IsoDate;
  /** the day after the previous salary; null for the first */
  minDate: IsoDate | null;
  /** today, or the day before the next salary */
  maxDate: IsoDate;
};

/**
 * Salary arrived (23b): the amount (prefilled with the last salary), its day, what's put
 * aside (and the goals' share of it, in €10 steps), and the planned spending that follows.
 */
export function SalaryForm(props: SalaryFormProps) {
  return (
    <FreshOnReturn>
      <SalaryFields {...props} />
    </FreshOnReturn>
  );
}

function SalaryFields({
  lastSalaryCents,
  firstTime,
  usualSavingsCents,
  previousLeftCents,
  today,
  existing,
  goals,
}: SalaryFormProps) {
  const id = useId();
  const router = useRouter();
  const [amount, setAmount] = useState(amountInputValue(lastSalaryCents));
  const [split, setSplit] = useState<Record<string, number>>(() =>
    Object.fromEntries(goals.map((goal) => [goal.id, goal.cents])),
  );
  const splitSum = Object.values(split).reduce((sum, cents) => sum + cents, 0);
  const [savings, setSavings] = useState(() =>
    Math.max(existing?.savingsCents ?? usualSavingsCents, splitSum),
  );
  const [date, setDate] = useState<IsoDate>(existing?.startDate ?? today);
  const [error, setError] = useState<Failure | null>(null);
  const [pending, startTransition] = useTransition();
  const salary = parseAmountCents(amount);
  const planned = salary === null ? null : salary - savings;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const input = {
        salary: amount,
        savingsCents: savings,
        startDate: date,
        split: goals
          .map((goal) => ({ goalId: goal.id, cents: split[goal.id] ?? 0 }))
          .filter((part) => part.cents > 0),
      };
      const result = existing
        ? await updatePeriod(existing.periodId, input)
        : await startPeriod(input);
      if (!result.ok) {
        setError(result);
        return;
      }
      // An edit replaces itself, so Back doesn't return to it (after a delete and Undo
      // its id would be gone).
      if (existing) router.replace("/money/history");
      else router.push("/money");
      showMessageToast(existing ? "Salary saved" : "New period started");
    });
  }

  function remove() {
    if (!existing) return;
    setError(null);
    startTransition(async () => {
      const result = await deletePeriod(existing.periodId);
      if (!result.ok) {
        setError({ ok: false, error: result.error });
        return;
      }
      router.replace("/money/history");
      showUndoToast(`Deleted: Salary ${formatEuros(lastSalaryCents)}`, () =>
        undoPeriodDelete(existing.periodId),
      );
    });
  }

  const fieldError = (field: Failure["field"]) =>
    error && error.field === field ? error.error : undefined;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-amount`}>
          <MoneyLabel>Amount</MoneyLabel>
        </label>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[17px] font-semibold"
          >
            €
          </span>
          <input
            id={`${id}-amount`}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={fieldError("salary") ? true : undefined}
            aria-describedby={`${id}-amount-hint`}
            className="h-13 w-full rounded-[14px] border-2 border-primary bg-muted pr-3.5 pl-8 text-[17px] font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60 aria-invalid:border-destructive"
          />
        </div>
        <span
          id={`${id}-amount-hint`}
          className={cn(
            "text-xs",
            fieldError("salary") ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {fieldError("salary") ??
            (existing
              ? `Saved as ${formatEuros(lastSalaryCents)}.`
              : firstTime
                ? `Your usual salary is ${formatEuros(lastSalaryCents)}. Check it.`
                : `Last time ${formatEuros(lastSalaryCents)}. It varies, so check it.`)}
        </span>
      </div>

      <DayChips
        label="Date"
        value={date}
        today={today}
        onChange={setDate}
        todaySuffix={formatShortDate(today)}
        error={fieldError("date")}
        min={existing?.minDate ?? undefined}
        max={existing?.maxDate}
      />

      <div className="rounded-[18px] bg-surface px-4 py-3">
        <div className="flex items-baseline justify-between">
          <MoneyLabel>Put aside this time</MoneyLabel>
          <span className="text-xs text-muted-foreground">
            Usual {formatEurosRounded(usualSavingsCents)}
          </span>
        </div>
        <div className="flex min-h-15 items-center gap-2.5">
          <span className="min-w-0 flex-1 text-[15px] font-semibold">
            Savings
          </span>
          <Stepper
            label="Savings"
            value={formatEuros(savings)}
            onLess={() =>
              setSavings((value) =>
                Math.max(splitSum, value - SAVINGS_STEP_CENTS),
              )
            }
            onMore={() =>
              setSavings((value) =>
                Math.min(salary ?? value, value + SAVINGS_STEP_CENTS),
              )
            }
            lessDisabled={savings <= splitSum}
            moreDisabled={salary !== null && savings >= salary}
          />
        </div>
        {goals.map((goal) => {
          const cents = split[goal.id] ?? 0;
          return (
            <div key={goal.id} className="flex min-h-15 items-center gap-2.5">
              <ColorDot color={goal.color} size={10} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold">
                  {goal.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {goal.hint}
                </span>
              </span>
              <Stepper
                label={goal.name}
                value={formatEuros(cents)}
                onLess={() =>
                  setSplit((current) => ({
                    ...current,
                    [goal.id]: Math.max(
                      0,
                      (current[goal.id] ?? 0) - SPLIT_STEP_CENTS,
                    ),
                  }))
                }
                onMore={() => {
                  setSplit((current) => ({
                    ...current,
                    [goal.id]: (current[goal.id] ?? 0) + SPLIT_STEP_CENTS,
                  }));
                  // The savings grow with the goals when they'd overflow.
                  setSavings((value) =>
                    Math.max(value, splitSum + SPLIT_STEP_CENTS),
                  );
                }}
                lessDisabled={cents === 0}
                moreDisabled={
                  salary !== null && splitSum + SPLIT_STEP_CENTS > salary
                }
              />
            </div>
          );
        })}
        {goals.length > 0 ? (
          <p className="flex justify-between border-t border-border pt-2.5 text-sm">
            <span className="text-muted-foreground">Not in a goal</span>
            <span className="font-semibold">
              {formatEuros(savings - splitSum)}
            </span>
          </p>
        ) : null}
        {fieldError("savings") ? (
          <p className="text-xs text-destructive">{fieldError("savings")}</p>
        ) : null}
      </div>

      <div className="flex items-baseline justify-between">
        <span className="text-sm text-muted-foreground">Planned to spend</span>
        <output
          aria-label="Planned to spend"
          className="font-display text-[34px] font-extrabold"
        >
          {planned === null
            ? "—"
            : `${planned < 0 ? "−" : ""}${formatEurosRounded(planned)}`}
        </output>
      </div>

      <p className="flex gap-2.5 rounded-[14px] bg-surface px-3.5 py-3 text-[13px] leading-snug text-foreground-soft">
        <span
          aria-hidden="true"
          className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
        />
        <span>
          {existing
            ? "The period runs from this salary to the next one. Its numbers follow the change."
            : previousLeftCents === null
              ? "Starts your first period. From now on, a period runs from one salary to the next."
              : `Starts a new period ${date === today ? "today" : `on ${formatShortDate(date)}`}. ${
                  previousLeftCents >= 0
                    ? `Last period ends with ${formatEurosRounded(previousLeftCents)} unspent: it stays in your accounts, nothing carries over in the budget.`
                    : `Last period ends ${formatEurosRounded(previousLeftCents)} over: nothing carries over in the budget.`
                }`}
        </span>
      </p>

      {error && error.field === undefined ? (
        <p role="alert" className="text-sm text-destructive">
          {error.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-13.5 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
      >
        {existing ? "Save" : "Start new period"}
      </button>
      {existing ? (
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="h-12 rounded-button font-semibold text-destructive disabled:opacity-60"
        >
          Delete salary
        </button>
      ) : null}
    </form>
  );
}
