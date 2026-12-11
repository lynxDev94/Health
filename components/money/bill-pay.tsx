"use client";

import {
  type FormEvent,
  useId,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { payBill, unpayBill } from "@/app/(app)/money/bills/actions";
import { showUndoToast } from "@/components/ui/undo-toast";
import { Sheet } from "@/components/workouts/sheet";
import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";
import {
  amountInputValue,
  formatEuros,
  parseAmountCents,
} from "@/lib/money/amount";
import type { BillPrompt } from "@/lib/money/bill-queries";

import { DayChips } from "./day-chips";

// One "How much?" sheet for the app: ticking a bill's task anywhere opens it.
let prompt: BillPrompt | null = null;
const listeners = new Set<() => void>();

function setPrompt(next: BillPrompt | null) {
  prompt = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Opens "How much?" for a bill (from a refused task tick or the Home card). */
export function openBillPay(next: BillPrompt) {
  setPrompt(next);
}

/** Rendered once in the app layout. */
export function BillPayHost() {
  const current = useSyncExternalStore(
    subscribe,
    () => prompt,
    () => null,
  );
  return (
    <Sheet
      open={current !== null}
      onClose={() => setPrompt(null)}
      title="How much?"
      subtitle={current ? `Pay ${current.name}` : undefined}
    >
      {current ? (
        // Keyed: a new bill starts with its own prefill.
        <BillPayForm
          key={`${current.billId}:${current.today}`}
          bill={current}
        />
      ) : null}
    </Sheet>
  );
}

function BillPayForm({ bill }: { bill: BillPrompt }) {
  const id = useId();
  const [amount, setAmount] = useState(
    bill.prefillCents === null ? "" : amountInputValue(bill.prefillCents),
  );
  const [paidOn, setPaidOn] = useState<IsoDate>(bill.today);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const cents = parseAmountCents(amount);

  function send(skip: boolean) {
    if (!skip && cents === null) {
      setError("Enter an amount, like 48.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await payBill({
        billId: bill.billId,
        due: bill.due,
        amount: skip ? null : amount,
        paidOn,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPrompt(null);
      showUndoToast(
        skip
          ? `Skipped: ${bill.name}`
          : `Paid: ${bill.name} · ${formatEuros(cents ?? 0)}`,
        () => unpayBill(result.paid),
      );
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col items-center gap-1 py-2.5">
        <label htmlFor={`${id}-amount`} className="sr-only">
          Amount in euros
        </label>
        <div className="flex items-center font-display text-[56px] leading-none font-extrabold">
          <span aria-hidden="true">€</span>
          <input
            id={`${id}-amount`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={amount}
            maxLength={12}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className="w-[6.5ch] bg-transparent text-center outline-none placeholder:text-muted-foreground focus-visible:underline focus-visible:decoration-primary focus-visible:decoration-4 focus-visible:underline-offset-8"
          />
        </div>
        {error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="text-xs text-destructive"
          >
            {error}
          </p>
        ) : null}
      </div>

      <DayChips
        label="Paid"
        value={paidOn}
        today={bill.today}
        min={addDays(bill.today, -60)}
        onChange={setPaidOn}
      />

      <div className="flex flex-col gap-2">
        <button
          type="submit"
          disabled={pending}
          className="h-14 rounded-button bg-primary font-bold text-primary-foreground disabled:opacity-60"
        >
          {cents === null ? "Save" : `Save · ${formatEuros(cents)}`}
        </button>
        <button
          type="button"
          onClick={() => send(true)}
          disabled={pending}
          className="h-12 rounded-button font-semibold text-muted-foreground disabled:opacity-60"
        >
          Skip this time
        </button>
      </div>
    </form>
  );
}

/** Home's Bills card: pay a due bill ("How much?"), like ticking its task in Life. */
export function PayBillButton({ bill }: { bill: BillPrompt }) {
  return (
    <button
      type="button"
      onClick={() => openBillPay(bill)}
      aria-label={`Pay ${bill.name}`}
      className="flex h-11 shrink-0 items-center rounded-full border border-track px-4 text-sm font-semibold"
    >
      Pay
    </button>
  );
}
