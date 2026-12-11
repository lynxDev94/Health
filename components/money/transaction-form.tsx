"use client";

import { Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type PointerEvent,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";

import {
  deleteTransaction,
  restoreTransaction,
  saveTransaction,
  type TransactionResult,
} from "@/app/(app)/money/actions";
import { showMessageToast, showUndoToast } from "@/components/ui/undo-toast";
import type { IsoDate } from "@/lib/dates/iso-date";
import { formatEuros, parseAmountCents } from "@/lib/money/amount";
import type { MoneyCategory } from "@/lib/money/categories";
import { categoryForNote } from "@/lib/money/note-memory";
import { cn } from "@/lib/utils";

import { DayChips } from "./day-chips";
import { FreshOnReturn } from "./fresh-on-return";
import { MoneyLabel } from "./money-header";
import { ColorDot, pillClass } from "./pill";

// Loaded on first use: most visits only pick a chip.
const CategorySheet = dynamic(
  () => import("./category-sheet").then((m) => m.CategorySheet),
  { ssr: false },
);
const NewCategorySheet = dynamic(
  () => import("./category-sheet").then((m) => m.NewCategorySheet),
  { ssr: false },
);

export type TransactionDraft = {
  id: string;
  kind: "expense" | "income";
  amount: string;
  categoryId: string | null;
  note: string;
  occurredOn: IsoDate;
  /** a bill payment: it stays an expense */
  billName: string | null;
};

const NOTE_MAX = 80;
/** A press this long on a category chip opens its options. */
const LONG_PRESS_MS = 500;

type FieldError = Exclude<TransactionResult, { ok: true }>;

type TransactionFormProps = {
  categories: MoneyCategory[];
  /** lower-cased note → category id */
  noteMemory: Record<string, string>;
  today: IsoDate;
  existing?: TransactionDraft;
  /** where Save (of an edit) and Delete go; a new one goes to Home */
  doneHref: string;
};

/**
 * Add expense (23a), and editing one from History (`existing`). The note remembers the
 * category used with it last time and picks it, unless a chip was already tapped.
 */
export function TransactionForm(props: TransactionFormProps) {
  return (
    <FreshOnReturn>
      <TransactionFields {...props} />
    </FreshOnReturn>
  );
}

function TransactionFields({
  categories,
  noteMemory,
  today,
  existing,
  doneHref,
}: TransactionFormProps) {
  const id = useId();
  const router = useRouter();
  const billName = existing?.billName ?? null;
  const [kind, setKind] = useState<"expense" | "income">(
    existing?.kind ?? "expense",
  );
  const [amount, setAmount] = useState(existing?.amount ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(
    existing?.categoryId ?? null,
  );
  // A chip tapped (or the saved one) wins over the note's memory.
  const [picked, setPicked] = useState(existing !== undefined);
  const [date, setDate] = useState<IsoDate>(existing?.occurredOn ?? today);
  const [error, setError] = useState<FieldError | null>(null);
  const [pending, startTransition] = useTransition();
  const [options, setOptions] = useState<MoneyCategory | null>(null);
  const [creating, setCreating] = useState(false);
  const cents = parseAmountCents(amount);

  function changeNote(value: string) {
    setNote(value);
    if (!picked) setCategoryId(categoryForNote(value, noteMemory));
  }

  function pick(next: string) {
    setPicked(true);
    setCategoryId(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (cents === null) {
      setError({
        ok: false,
        field: "amount",
        error: "Enter an amount, like 23.40.",
      });
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await saveTransaction(existing?.id ?? null, {
        kind,
        amount,
        categoryId: kind === "expense" ? categoryId : null,
        note,
        occurredOn: date,
      });
      // A new one redirects to Home, which shows "Saved" with Undo.
      if (!result) return;
      if (!result.ok) {
        setError(result);
        return;
      }
      router.push(doneHref);
      showMessageToast(
        `Saved: ${formatEuros(result.amountCents)} · ${result.categoryName ?? "Income"}`,
      );
    });
  }

  function remove() {
    if (!existing) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteTransaction(existing.id);
      if (!result.ok) {
        setError({ ok: false, error: result.error });
        return;
      }
      router.push(doneHref);
      const saved = parseAmountCents(existing.amount) ?? 0;
      showUndoToast(`Deleted: ${formatEuros(saved)}`, () =>
        restoreTransaction(existing.id),
      );
    });
  }

  const fieldError = (field: FieldError["field"]) =>
    error && error.field === field ? error.error : undefined;

  return (
    <>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
        <fieldset
          aria-describedby={billName ? `${id}-bill` : undefined}
          className="flex h-11 rounded-[14px] bg-muted p-1"
        >
          <legend className="sr-only">Type</legend>
          {(["expense", "income"] as const).map((value) => {
            const locked = billName !== null && value === "income";
            return (
              <label
                key={value}
                className={cn(
                  "flex flex-1 items-center justify-center rounded-[10px] text-sm has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
                  locked ? "cursor-not-allowed opacity-50" : "cursor-pointer",
                  kind === value
                    ? "bg-inverse font-bold text-inverse-foreground"
                    : "font-semibold text-foreground-soft",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-kind`}
                  value={value}
                  checked={kind === value}
                  disabled={locked}
                  onChange={() => setKind(value)}
                  className="sr-only"
                />
                {value === "expense" ? "Expense" : "Income"}
              </label>
            );
          })}
        </fieldset>
        {billName ? (
          <p id={`${id}-bill`} className="text-xs text-muted-foreground">
            A payment for {billName}, so it stays an expense. Log income on its
            own.
          </p>
        ) : null}

        <div className="flex flex-col items-center gap-1 py-2.5">
          <label htmlFor={`${id}-amount`} className="sr-only">
            Amount in euros
          </label>
          <div className="flex items-center font-display text-[64px] leading-none font-extrabold">
            <span aria-hidden="true">€</span>
            <input
              id={`${id}-amount`}
              inputMode="decimal"
              autoComplete="off"
              // A new expense starts at the amount; editing shows the whole form first.
              autoFocus={!existing}
              placeholder="0"
              value={amount}
              maxLength={12}
              onChange={(event) => setAmount(event.target.value)}
              aria-invalid={fieldError("amount") ? true : undefined}
              aria-describedby={
                fieldError("amount") ? `${id}-amount-error` : undefined
              }
              className="w-[6.5ch] bg-transparent text-center outline-none placeholder:text-muted-foreground focus-visible:underline focus-visible:decoration-primary focus-visible:decoration-4 focus-visible:underline-offset-8"
            />
          </div>
          {fieldError("amount") ? (
            <p id={`${id}-amount-error`} className="text-xs text-destructive">
              {fieldError("amount")}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-note`}>
            <MoneyLabel>Where / note</MoneyLabel>
          </label>
          <input
            id={`${id}-note`}
            value={note}
            maxLength={NOTE_MAX}
            onChange={(event) => changeNote(event.target.value)}
            autoComplete="off"
            aria-describedby={`${id}-note-hint`}
            className="h-13 rounded-[14px] border border-track bg-muted px-3.5 text-[17px] font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
          />
          <span
            id={`${id}-note-hint`}
            className="text-xs text-muted-foreground"
          >
            {fieldError("note") ??
              (kind === "expense"
                ? "Optional. Typing the same note again picks its category for you."
                : "Optional.")}
          </span>
        </div>

        {kind === "expense" ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2">
              <MoneyLabel>Category</MoneyLabel>
            </legend>
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <CategoryChip
                  key={category.id}
                  category={category}
                  selected={categoryId === category.id}
                  onPick={() => pick(category.id)}
                  onOptions={() => setOptions(category)}
                />
              ))}
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="flex h-11 items-center gap-1 rounded-full border border-dashed border-border-strong px-3.5 text-[13px] font-semibold text-foreground-soft"
              >
                <Plus size={14} aria-hidden="true" />
                New
              </button>
            </div>
            <span className="text-xs text-muted-foreground">
              {fieldError("category") ??
                "No category goes to Other. Hold a category to edit it."}
            </span>
          </fieldset>
        ) : null}

        <DayChips
          label="When"
          value={date}
          today={today}
          onChange={setDate}
          error={fieldError("date")}
        />

        {error && error.field === undefined ? (
          <p role="alert" className="text-sm text-destructive">
            {error.error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="mt-1.5 h-13.5 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
        >
          {cents === null ? "Save" : `Save · ${formatEuros(cents)}`}
        </button>
        {existing ? (
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            className="h-12 rounded-button font-semibold text-destructive disabled:opacity-60"
          >
            Delete
          </button>
        ) : null}
      </form>

      {/* Outside the form: a sheet's own form would also submit this one. */}
      {creating ? (
        <NewCategorySheet
          open
          onClose={() => setCreating(false)}
          categories={categories}
          onCreated={pick}
        />
      ) : null}
      {options ? (
        <CategorySheet
          category={options}
          categories={categories}
          onClose={() => setOptions(null)}
          onDeleted={(deletedId) => {
            if (categoryId === deletedId) setCategoryId(null);
          }}
        />
      ) : null}
    </>
  );
}

/** A category chip: tap picks it, a long press (or right click) opens its options. */
function CategoryChip({
  category,
  selected,
  onPick,
  onOptions,
}: {
  category: MoneyCategory;
  selected: boolean;
  onPick: () => void;
  onOptions: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  function cancel() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    longPressed.current = false;
    cancel();
    timer.current = setTimeout(() => {
      longPressed.current = true;
      onOptions();
    }, LONG_PRESS_MS);
  }

  return (
    <button
      type="button"
      aria-pressed={selected}
      onPointerDown={onPointerDown}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(event) => {
        event.preventDefault();
        cancel();
        longPressed.current = true;
        onOptions();
      }}
      onClick={() => {
        // The click that ends a long press doesn't also pick the chip.
        if (longPressed.current) {
          longPressed.current = false;
          return;
        }
        onPick();
      }}
      className={cn(
        pillClass(selected),
        "select-none [-webkit-touch-callout:none]",
      )}
    >
      <ColorDot color={category.color} />
      {category.name}
    </button>
  );
}
