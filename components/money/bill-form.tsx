"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState, useTransition } from "react";

import { deleteBill, saveBill } from "@/app/(app)/money/bills/actions";
import { Field, inputClass } from "@/components/ui/field";
import { Sheet } from "@/components/workouts/sheet";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { MoneyCategory } from "@/lib/money/categories";
import {
  BILL_NAME_MAX,
  BILL_REPEAT_LABELS,
  BILL_REPEATS,
  type BillRepeat,
  billNextDue,
  billScheduleLabel,
  ordinalDay,
  withDueDay,
} from "@/lib/rules/money/bills";
import { cn } from "@/lib/utils";

import { FreshOnReturn } from "./fresh-on-return";
import { MoneyLabel } from "./money-label";
import { ColorDot, pillClass } from "./pill";

export type BillFormValues = {
  name: string;
  categoryId: string | null;
  dueDay: number;
  /** the day the next payment is due (the open task's cycle) */
  nextDue: IsoDate;
  repeat: BillRepeat;
  amountVaries: boolean;
  usualAmount: string;
};

type FieldName = "name" | "categoryId" | "nextDue" | "usualAmount";

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

/**
 * New bill / edit bill (24b). Saving creates (or keeps) the Life task "Pay <name>";
 * `taskId` turns an existing task into the bill's task instead. Starts fresh on every
 * visit (Next keeps a left screen mounted).
 */
export function BillForm(props: BillFormProps) {
  return (
    <FreshOnReturn>
      <BillFormFields {...props} />
    </FreshOnReturn>
  );
}

type BillFormProps = {
  billId?: string | null;
  taskId?: string | null;
  initial: BillFormValues;
  categories: readonly MoneyCategory[];
  /** the user's today */
  today: IsoDate;
  /** where Save and Delete go; null: back to where the form was opened from */
  doneHref: string | null;
};

/**
 * A new due day moves the next due day within its month, on to the next cycle if that
 * would put a bill that wasn't overdue into the past.
 */
function movedDueDay(
  current: BillFormValues,
  day: number,
  today: IsoDate,
): IsoDate {
  const moved = withDueDay(current.nextDue, day);
  return moved < today && current.nextDue >= today
    ? billNextDue(moved, day, current.repeat)
    : moved;
}

/**
 * Picking a next due day picks the due day too, except a month's last day standing in
 * for a later one (Feb 28 for the 31st keeps the 31st).
 */
function pickedDueDay(date: IsoDate, dueDay: number): number {
  const day = Number(date.slice(8, 10));
  const lastOfMonth = withDueDay(date, 31) === date;
  return lastOfMonth && dueDay > day ? dueDay : day;
}

function BillFormFields({
  billId = null,
  taskId = null,
  initial,
  categories,
  today,
  doneHref,
}: BillFormProps) {
  const id = useId();
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<{
    field?: string;
    message: string;
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const name = values.name.replace(/\s+/g, " ").trim();

  function set<K extends keyof BillFormValues>(
    key: K,
    value: BillFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function done() {
    if (doneHref) router.replace(doneHref);
    else router.back();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values.categoryId) {
      setError({ field: "categoryId", message: "Pick a category." });
      return;
    }
    setError(null);
    const categoryId = values.categoryId;
    startTransition(async () => {
      const result = await saveBill({ ...values, categoryId, billId, taskId });
      if (result.ok) done();
      else setError({ field: result.field, message: result.error });
    });
  }

  function remove(deleteTask: boolean) {
    if (!billId) return;
    startTransition(async () => {
      const result = await deleteBill(billId, deleteTask);
      if (result.ok) {
        setConfirming(false);
        done();
      } else setError({ message: result.error });
    });
  }

  const fieldError = (field: FieldName) =>
    error?.field === field ? error.message : undefined;

  return (
    <>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <Field label="NAME" htmlFor={`${id}-name`} error={fieldError("name")}>
          <input
            id={`${id}-name`}
            required
            autoFocus={billId === null && !initial.name}
            maxLength={BILL_NAME_MAX}
            placeholder="Electricity · Ignitis"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            autoComplete="off"
            aria-invalid={fieldError("name") ? true : undefined}
            className={inputClass}
          />
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2">
            <MoneyLabel>Category</MoneyLabel>
          </legend>
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                aria-pressed={values.categoryId === category.id}
                onClick={() => set("categoryId", category.id)}
                className={pillClass(values.categoryId === category.id)}
              >
                <ColorDot color={category.color} />
                {category.name}
              </button>
            ))}
          </div>
          {fieldError("categoryId") ? (
            <p className="text-xs text-destructive">
              {fieldError("categoryId")}
            </p>
          ) : null}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <Field label="DUE DAY" htmlFor={`${id}-day`}>
            <select
              id={`${id}-day`}
              value={values.dueDay}
              onChange={(event) => {
                const day = Number(event.target.value);
                setValues((current) => ({
                  ...current,
                  dueDay: day,
                  nextDue: movedDueDay(current, day, today),
                }));
              }}
              className={inputClass}
            >
              {DAYS.map((day) => (
                <option key={day} value={day}>
                  {ordinalDay(day)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="REPEATS" htmlFor={`${id}-repeat`}>
            <select
              id={`${id}-repeat`}
              value={values.repeat}
              onChange={(event) =>
                set("repeat", event.target.value as BillRepeat)
              }
              className={inputClass}
            >
              {BILL_REPEATS.map((repeat) => (
                <option key={repeat} value={repeat}>
                  {BILL_REPEAT_LABELS[repeat]}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field
          label="NEXT DUE"
          htmlFor={`${id}-next`}
          error={fieldError("nextDue")}
        >
          <input
            id={`${id}-next`}
            type="date"
            required
            value={values.nextDue}
            onChange={(event) => {
              const date = event.target.value;
              if (!date) return;
              setValues((current) => ({
                ...current,
                nextDue: date,
                dueDay: pickedDueDay(date, current.dueDay),
              }));
            }}
            aria-invalid={fieldError("nextDue") ? true : undefined}
            className={inputClass}
          />
        </Field>

        <div className="flex min-h-14 items-center gap-3 rounded-[14px] bg-muted px-3.5 py-2">
          <span className="flex flex-1 flex-col">
            <span id={`${id}-varies`} className="text-[15px] font-semibold">
              Amount varies
            </span>
            <span className="text-xs text-muted-foreground">
              Ask me how much each time, prefilled with last time
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={values.amountVaries}
            aria-labelledby={`${id}-varies`}
            onClick={() => set("amountVaries", !values.amountVaries)}
            className="flex h-11 w-15 shrink-0 items-center"
          >
            <span
              className={cn(
                "flex h-7.5 w-13 items-center rounded-full p-0.75 transition-colors",
                values.amountVaries ? "justify-end bg-primary" : "bg-track",
              )}
            >
              <span className="size-6 rounded-full bg-foreground" />
            </span>
          </button>
        </div>

        <Field
          label="USUAL AMOUNT (€, OPTIONAL)"
          htmlFor={`${id}-usual`}
          error={fieldError("usualAmount")}
        >
          <input
            id={`${id}-usual`}
            inputMode="decimal"
            placeholder="48"
            value={values.usualAmount}
            onChange={(event) => set("usualAmount", event.target.value)}
            autoComplete="off"
            aria-invalid={fieldError("usualAmount") ? true : undefined}
            aria-describedby={`${id}-usual-hint`}
            className={inputClass}
          />
          <span
            id={`${id}-usual-hint`}
            className="text-xs text-muted-foreground"
          >
            Only for planning. You confirm the real amount when you pay.
          </span>
        </Field>

        <p className="rounded-[14px] border border-track px-3.5 py-3 text-sm text-foreground-soft">
          {billId === null && taskId === null
            ? "Creates a repeating task in Life: "
            : "Its task in Life: "}
          <strong className="font-semibold text-foreground">
            Pay {name || "…"} ·{" "}
            {billScheduleLabel(values.dueDay, values.repeat)}
          </strong>
          . Ticking it asks &ldquo;How much?&rdquo; and logs the expense here.
        </p>

        {error &&
        !["name", "categoryId", "nextDue", "usualAmount"].includes(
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
          Save bill
        </button>
        {billId ? (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={pending}
            className="h-12 rounded-button font-semibold text-destructive disabled:opacity-60"
          >
            Delete bill
          </button>
        ) : null}
      </form>

      <Sheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Delete bill?"
        subtitle="Also delete its task in Life?"
      >
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => remove(true)}
            disabled={pending}
            className="h-13 rounded-button bg-destructive font-semibold text-destructive-foreground disabled:opacity-60"
          >
            Delete bill and task
          </button>
          <button
            type="button"
            onClick={() => remove(false)}
            disabled={pending}
            className="h-13 rounded-button border border-track font-semibold disabled:opacity-60"
          >
            Keep the task
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="h-12 rounded-button font-semibold text-muted-foreground"
          >
            Cancel
          </button>
        </div>
      </Sheet>
    </>
  );
}
