"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import {
  deleteTransaction,
  restoreTransaction,
} from "@/app/(app)/money/actions";
import {
  closeSwipeRows,
  SWIPE_ACTION_WIDTH,
  SwipeRow,
} from "@/components/life/swipe-row";
import { showMessageToast, showUndoToast } from "@/components/ui/undo-toast";

/** The row's look, shared with the salary rows (which aren't editable here). */
export type HistoryRowView = {
  title: string;
  detail: string;
  /** "−€23" / "+€2,600" */
  amount: string;
  income: boolean;
  /** the category's colour; null for income */
  color: string | null;
};

/** A transaction in History: tap to edit, swipe left to delete (with Undo). */
export function HistoryRow({ id, view }: { id: string; view: HistoryRowView }) {
  const [pending, startTransition] = useTransition();
  const [hidden, setHidden] = useState(false);

  function remove() {
    closeSwipeRows();
    setHidden(true);
    startTransition(async () => {
      const result = await deleteTransaction(id);
      if (!result.ok) {
        setHidden(false);
        showMessageToast(result.error);
        return;
      }
      showUndoToast(`Deleted: ${view.title}`, async () => {
        const restored = await restoreTransaction(id);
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
          href={`/money/transactions/${id}`}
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

export function RowBody({ view }: { view: HistoryRowView }) {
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
