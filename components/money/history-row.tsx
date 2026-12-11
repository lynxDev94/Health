"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import {
  deletePeriod,
  deleteTransaction,
  restoreTransaction,
} from "@/app/(app)/money/actions";
import {
  closeSwipeRows,
  SWIPE_ACTION_WIDTH,
  SwipeRow,
} from "@/components/life/swipe-row";
import { showMessageToast, showUndoToast } from "@/components/ui/undo-toast";

import { undoPeriodDelete } from "./undo-period";

/** What a row opens and deletes: an expense or income, or a salary (its period). */
export type HistoryTarget =
  { kind: "transaction"; id: string } | { kind: "salary"; periodId: string };

/** The row's look. */
export type HistoryRowView = {
  title: string;
  detail: string;
  /** "−€23" / "+€2,600" */
  amount: string;
  income: boolean;
  /** the category's colour; null for income */
  color: string | null;
};

/** Deletes the row's item; resolves to its Undo, or the error. */
async function deleteTarget(
  target: HistoryTarget,
): Promise<
  | { ok: true; undo: () => Promise<{ ok: boolean; undoError?: string }> }
  | { ok: false; error: string }
> {
  if (target.kind === "transaction") {
    const result = await deleteTransaction(target.id);
    return result.ok
      ? { ok: true, undo: () => restoreTransaction(target.id) }
      : result;
  }
  const result = await deletePeriod(target.periodId);
  return result.ok
    ? { ok: true, undo: () => undoPeriodDelete(result.snapshot) }
    : result;
}

function targetHref(target: HistoryTarget): string {
  return target.kind === "transaction"
    ? `/money/transactions/${target.id}`
    : `/money/salary/${target.periodId}`;
}

/** A History row: tap to edit, swipe left to delete (with Undo). */
export function HistoryRow({
  target,
  view,
}: {
  target: HistoryTarget;
  view: HistoryRowView;
}) {
  const [pending, startTransition] = useTransition();
  const [hidden, setHidden] = useState(false);

  function remove() {
    closeSwipeRows();
    setHidden(true);
    startTransition(async () => {
      const result = await deleteTarget(target);
      if (!result.ok) {
        setHidden(false);
        showMessageToast(result.error);
        return;
      }
      showUndoToast(`Deleted: ${view.title} ${view.amount}`, async () => {
        const restored = await result.undo();
        if (restored.ok) setHidden(false);
        return restored;
      });
    });
  }

  if (hidden) return null;

  return (
    <li className="border-b border-border last:border-b-0">
      <SwipeRow
        count={1}
        actions={
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            style={{ width: SWIPE_ACTION_WIDTH }}
            className="flex h-full flex-col items-center justify-center gap-1 bg-destructive text-xs font-semibold text-destructive-foreground"
          >
            <Trash2 size={18} aria-hidden="true" />
            Delete
          </button>
        }
      >
        <Link
          href={targetHref(target)}
          // Up to 300 rows: load an edit screen on tap, not every one in view.
          prefetch={false}
          // A mouse swipe would otherwise drag the link itself and cancel the swipe.
          draggable={false}
          className="flex min-h-14 flex-1 items-center gap-3 py-1"
        >
          <RowBody view={view} />
        </Link>
      </SwipeRow>
    </li>
  );
}

function RowBody({ view }: { view: HistoryRowView }) {
  return (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted">
        <span
          aria-hidden="true"
          // The category's colour is the user's data (one of eight).
          style={view.color ? { backgroundColor: view.color } : undefined}
          className={
            view.color
              ? "size-3 rounded-full"
              : "size-3 rounded-full bg-primary"
          }
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">
          {view.title}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {view.detail}
        </span>
      </span>
      <span
        className={
          view.income
            ? "shrink-0 text-[15px] font-bold text-primary-text"
            : "shrink-0 text-[15px] font-bold"
        }
      >
        {view.amount}
      </span>
    </>
  );
}
