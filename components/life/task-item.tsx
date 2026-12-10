"use client";

import { Check } from "lucide-react";
import {
  type ReactNode,
  useId,
  useOptimistic,
  useState,
  useTransition,
} from "react";

import { reopenTask, setStarred } from "@/app/(app)/life/actions";
import { StarIcon } from "@/components/icons";
import type { LifeTask } from "@/lib/life/queries";
import { repeatLabel } from "@/lib/life/repeat-label";
import { cn } from "@/lib/utils";

import { CompleteTaskButton } from "./complete-task-button";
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
};

/**
 * A task in a list (17b): the ring completes it, the title opens the task sheet, the star
 * adds it to Focus. A done task (Show completed) has a filled ring that reopens it.
 */
export function TaskItem({
  task,
  meta,
  star,
  trailing,
  leading,
}: TaskItemProps) {
  const sheet = useTaskSheet();
  const metaId = useId();
  const done = task.completedAt !== null;
  const line = task.repeat
    ? [meta, repeatLabel(task.repeat)].filter(Boolean).join(" · ")
    : meta;
  return (
    <li className="flex min-h-14 items-center gap-1 border-b border-border last:border-b-0">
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
            onClick={() => sheet.open(task)}
            aria-label={`Open: ${task.title}`}
            aria-describedby={line ? metaId : undefined}
            className="block min-h-11 w-full text-left"
          >
            <TitleAndMeta title={task.title} meta={line} metaId={metaId} />
          </button>
        ) : (
          <TitleAndMeta
            title={task.title}
            meta={line}
            metaId={metaId}
            done={done}
          />
        )}
      </div>
      {trailing}
      {star && !done ? <StarButton task={task} /> : null}
    </li>
  );
}

function TitleAndMeta({
  title,
  meta,
  metaId,
  done = false,
}: {
  title: string;
  meta: string;
  metaId: string;
  done?: boolean;
}) {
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
      {meta ? (
        <span
          id={metaId}
          className="mt-0.5 block truncate text-xs text-muted-foreground"
        >
          {meta}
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
