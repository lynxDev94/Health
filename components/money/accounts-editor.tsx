"use client";

import { ChevronRight, Plus } from "lucide-react";
import { type FormEvent, useId, useState, useTransition } from "react";

import {
  addAccount,
  deleteAccount,
  restoreAccount,
  updateAccount,
} from "@/app/(app)/money/accounts/actions";
import { Field, inputClass } from "@/components/ui/field";
import { showUndoToast } from "@/components/ui/undo-toast";
import { Sheet } from "@/components/workouts/sheet";
import type { IsoDate } from "@/lib/dates/iso-date";
import { amountInputValue, formatEurosRounded } from "@/lib/money/amount";
import { formatShortDate } from "@/lib/money/format";
import { ACCOUNT_NAME_MAX } from "@/lib/money/goals";
import { callAction } from "@/lib/workouts/call-action";

export type AccountRow = {
  id: string;
  name: string;
  /** the latest balance; null before the first one */
  balanceCents: number | null;
  asOf: IsoDate | null;
};

type Editing = { kind: "new" } | { kind: "edit"; account: AccountRow };

function signed(cents: number): string {
  return `${cents < 0 ? "−" : ""}${formatEurosRounded(cents)}`;
}

/** Accounts (22a "Net worth"): balances you update by hand; a card or loan is negative. */
export function AccountsEditor({
  accounts,
}: {
  accounts: readonly AccountRow[];
}) {
  const [editing, setEditing] = useState<Editing | null>(null);

  return (
    <>
      {accounts.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border rounded-[18px] bg-surface">
          {accounts.map((account) => (
            <li key={account.id}>
              <button
                type="button"
                onClick={() => setEditing({ kind: "edit", account })}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{account.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {account.asOf
                      ? `Updated ${formatShortDate(account.asOf)}`
                      : "No balance yet"}
                  </span>
                </span>
                <span className="font-semibold">
                  {account.balanceCents === null
                    ? "—"
                    : signed(account.balanceCents)}
                </span>
                <ChevronRight
                  size={18}
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[18px] bg-surface p-4 text-sm text-muted-foreground">
          Add your bank, savings and cash. Update a balance when you check it;
          Home shows the total and how it changed in a month.
        </p>
      )}
      <button
        type="button"
        onClick={() => setEditing({ kind: "new" })}
        className="flex h-13 items-center justify-center gap-2 rounded-button border border-track font-semibold"
      >
        <Plus size={18} aria-hidden="true" />
        Add account
      </button>
      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.kind === "edit" ? editing.account.name : "New account"}
      >
        {editing ? (
          <AccountForm
            key={editing.kind === "edit" ? editing.account.id : "new"}
            account={editing.kind === "edit" ? editing.account : null}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Sheet>
    </>
  );
}

function AccountForm({
  account,
  onDone,
}: {
  account: AccountRow | null;
  onDone: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(account?.name ?? "");
  const [balance, setBalance] = useState(
    account?.balanceCents == null
      ? ""
      : `${account.balanceCents < 0 ? "-" : ""}${amountInputValue(Math.abs(account.balanceCents))}`,
  );
  const [error, setError] = useState<{
    field?: string;
    message: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await callAction(() =>
        account
          ? updateAccount(account.id, { name, balance })
          : addAccount({ name, balance }),
      );
      if (result.ok) onDone();
      else
        setError({
          field: "field" in result ? result.field : undefined,
          message: result.error,
        });
    });
  }

  function remove() {
    if (!account) return;
    startTransition(async () => {
      const result = await callAction(() => deleteAccount(account.id));
      if (!result.ok) {
        setError({ message: result.error });
        return;
      }
      onDone();
      showUndoToast(`Deleted: ${account.name}`, async () => {
        const undone = await restoreAccount(account.id);
        return undone.ok ? undone : { ok: false, undoError: undone.error };
      });
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field
        label="NAME"
        htmlFor={`${id}-name`}
        error={error?.field === "name" ? error.message : undefined}
      >
        <input
          id={`${id}-name`}
          maxLength={ACCOUNT_NAME_MAX}
          placeholder="Bank"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          className={inputClass}
        />
      </Field>
      <Field
        label="BALANCE TODAY (€)"
        htmlFor={`${id}-balance`}
        error={error?.field === "balance" ? error.message : undefined}
      >
        <input
          id={`${id}-balance`}
          inputMode="decimal"
          placeholder="1200"
          value={balance}
          onChange={(event) => setBalance(event.target.value)}
          autoComplete="off"
          aria-describedby={`${id}-balance-hint`}
          className={inputClass}
        />
        <span
          id={`${id}-balance-hint`}
          className="text-xs text-muted-foreground"
        >
          A credit card or a loan: a minus amount, like -350.
        </span>
      </Field>
      {error && error.field === undefined ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-13 rounded-button bg-primary font-display text-[20px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
      >
        Save
      </button>
      {account ? (
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="h-12 rounded-button font-semibold text-destructive disabled:opacity-60"
        >
          Delete account
        </button>
      ) : null}
    </form>
  );
}
