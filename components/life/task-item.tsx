"use client";

import { Check, ListChecks, Trash2 } from "lucide-react";
import {
  type ReactNode,
  useId,
  useOptimistic,
  useState,
  useTransition,
} from "react";

import {
  completeTask,
  deleteTask,
  reopenTask,
  restoreTask,
  setStarred,
} from "@/app/(app)/life/actions";
import { StarIcon } from "@/components/icons";
import { openBillPay } from "@/components/money/bill-pay";
import { showUndoToast } from "@/components/ui/undo-toast";
import {
  checklistProgress,
  checklistProgressLabel,
} from "@/lib/life/checklist";
import type { LifeTask } from "@/lib/life/queries";
import type { BillPrompt } from "@/lib/money/bill-queries";
import { repeatLabel } from "@/lib/life/repeat-label";
import { cn } from "@/lib/utils";

import { CompleteTaskButton } from "./complete-task-button";
import { useReorderGroup } from "./reorder-group";
import { closeSwipeRows, SWIPE_ACTION_WIDTH, SwipeRow } from "./swipe-row";
import { useTaskSheet } from "./task-sheet";

type TaskItemProps = {
  task: LifeTask;
  /** the grey line under the title */
  meta: string;
  /** the Add to / Remove from Focus star on the right */
  star?: boolean;
  /** an extra action on the right (Nudge, → Next) */
  trailing?: ReactNode;
  /** something on the left instead of nothing (Waiting's initial, Scheduled's date) */
  leading?: ReactNode;
  /** inside SortableTasks, which renders the list item itself */
  bare?: boolean;
};

/**
 * A task in a list (17b): the ring completes it, the title opens the task sheet, the star
 * adds it to Focus. A done task (Show completed) has a filled ring that reopens it.
 * Swiping the row left shows Done and Delete (a done task: Delete only), both with Undo.
 */
export function TaskItem({
  task,
  meta,
  star,
  trailing,
  leading,
  bare = false,
}: TaskItemProps) {
  const sheet = useTaskSheet();
  const group = useReorderGroup();
  const metaId = useId();
  const done = task.completedAt !== null;
  // Hidden after a swipe action until the row's state changes (done, reopened) or Undo.
  const [goneFrom, setGoneFrom] = useState<string | null | undefined>(
    undefined,
  );
  const gone = goneFrom !== undefined && goneFrom === task.completedAt;
  const [failed, setFailed] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const line = task.repeat
    ? [meta, repeatLabel(task.repeat)].filter(Boolean).join(" · ")
    : meta;

  /**
   * Hides the row at once (it leaves for good when the page refreshes) and offers Undo,
   * which shows it again: the same row comes back if it was never unmounted.
   */
  function swipeAction(
    run: () => Promise<
      | { ok: true; changed?: boolean }
      | { ok: false; error: string; bill?: BillPrompt }
    >,
    message: string,
    undo: () => Promise<{ ok: boolean }>,
  ) {
    closeSwipeRows();
    setFailed(null);
    setGoneFrom(task.completedAt);
    startTransition(async () => {
      const result = await run();
      if (!result.ok) {
        setGoneFrom(undefined);
        // A bill's task: "How much?" ticks it.
        if (result.bill) openBillPay(result.bill);
        else setFailed(result.error);
        return;
      }
      if (result.changed === false) return;
      showUndoToast(message, async () => {
        const undone = await undo();
        if (undone.ok) setGoneFrom(undefined);
        return undone;
      });
    });
  }

  function swipeDone() {
    swipeAction(
      () => completeTask(task.id),
      `Done: ${task.title}`,
      () => reopenTask(task.id, { undo: true }),
    );
  }

  function swipeDelete() {
    swipeAction(
      () => deleteTask(task.id),
      `Deleted: ${task.title}`,
      () => restoreTask(task.id),
    );
  }

  if (gone) return null;

  const row = (
    <SwipeRow
      count={done ? 1 : 2}
      actions={
        <>
          {done ? null : (
            <SwipeAction
              label="Done"
              onClick={swipeDone}
              className="bg-primary text-primary-foreground"
            >
              <Check size={20} strokeWidth={3} aria-hidden="true" />
            </SwipeAction>
          )}
          <SwipeAction
            label="Delete"
            onClick={swipeDelete}
            className="bg-destructive text-destructive-foreground"
          >
            <Trash2 size={20} aria-hidden="true" />
          </SwipeAction>
        </>
      }
    >
      <div className="flex min-h-14 w-full items-center gap-1">
        {leading}
        {done ? (
          <ReopenButton task={task} />
        ) : (
          <CompleteTaskButton
            taskId={task.id}
            title={task.title}
            className="-ml-2.5"
          />
        )}
        <div className="min-w-0 flex-1 py-2">
          {sheet && !done ? (
            <button
              type="button"
              onClick={() => sheet.open(task, group)}
              aria-label={`Open: ${task.title}`}
              aria-describedby={
                line || task.checklist.length > 0 ? metaId : undefined
              }
              className="block min-h-11 w-full text-left"
            >
              <TitleAndMeta
                title={task.title}
                meta={line}
                metaId={metaId}
                checklist={task.checklist}
              />
            </button>
          ) : (
            <TitleAndMeta
              title={task.title}
              meta={line}
              metaId={metaId}
              checklist={task.checklist}
              done={done}
            />
          )}
          {failed ? (
            <span
              role="alert"
              className="block text-xs font-semibold text-destructive"
            >
              {failed}
            </span>
          ) : null}
        </div>
        {trailing}
        {star && !done ? <StarButton task={task} /> : null}
      </div>
    </SwipeRow>
  );
  if (bare) return row;
  return <li className="border-b border-border last:border-b-0">{row}</li>;
}

function SwipeAction({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ width: SWIPE_ACTION_WIDTH }}
      className={cn(
        "flex h-full flex-col items-center justify-center gap-0.5 text-xs font-bold",
        className,
      )}
    >
      {children}
      {label}
    </button>
  );
}

function TitleAndMeta({
  title,
  meta,
  metaId,
  checklist,
  done = false,
}: {
  title: string;
  meta: string;
  metaId: string;
  checklist: LifeTask["checklist"];
  done?: boolean;
}) {
  const progress = checklistProgress(checklist);
  return (
    <>
      <span
        className={cn(
          "block text-[15px] leading-snug font-medium break-words",
          done && "text-muted-foreground line-through",
        )}
      >
        {title}
      </span>
      {meta || progress ? (
        <span
          id={metaId}
          className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground"
        >
          {progress ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold">
              <ListChecks size={13} aria-hidden="true" />
              <span aria-hidden="true">{progress}</span>
              <span className="sr-only">
                {checklistProgressLabel(checklist)}
              </span>
              {meta ? <span aria-hidden="true"> ·</span> : null}
            </span>
          ) : null}
          <span className="truncate">{meta}</span>
        </span>
      ) : null}
    </>
  );
}

function StarButton({ task }: { task: LifeTask }) {
  const [starred, setOptimistic] = useOptimistic(task.starred);
  const [error, setError] = useState(false);
  const [, startTransition] = useTransition();

  function toggle() {
    const next = !starred;
    setError(false);
    startTransition(async () => {
      setOptimistic(next);
      const result = await setStarred(task.id, next);
      if (!result.ok) setError(true);
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={starred}
      aria-label={`${starred ? "Remove from Focus" : "Add to Focus"}: ${task.title}`}
      className={cn(
        "-mr-2.5 flex size-11 shrink-0 items-center justify-center",
        starred ? "text-primary-text" : "text-border-strong",
        error && "text-destructive",
      )}
    >
      <StarIcon
        size={20}
        fill={starred ? "currentColor" : "none"}
        strokeWidth={2}
      />
      <span role="status" className="sr-only">
        {error ? "Couldn't save the star. Try again." : ""}
      </span>
    </button>
  );
}

function ReopenButton({ task }: { task: LifeTask }) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        if (pending) return;
        setFailed(false);
        startTransition(async () => {
          const result = await reopenTask(task.id);
          if (!result.ok) setFailed(true);
        });
      }}
      aria-disabled={pending || undefined}
      aria-label={`Not done: ${task.title}`}
      className="-ml-2.5 flex size-11 shrink-0 items-center justify-center"
    >
      <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check size={14} strokeWidth={3} aria-hidden="true" />
      </span>
      <span role="status" className="sr-only">
        {failed ? "Couldn't reopen it. Try again." : ""}
      </span>
    </button>
  );
}
