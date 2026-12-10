import Link from "next/link";

import { CompleteTaskButton } from "@/components/life/complete-task-button";
import type { IsoDate } from "@/lib/dates/iso-date";
import { taskMeta } from "@/lib/life/format";
import { getOpenLifeTasks } from "@/lib/life/queries";
import { focusPreview, focusView } from "@/lib/rules/gtd/focus";

/**
 * Life's Focus on Health's Today: today's top 3 (or the first three on Focus). Tapping a
 * ring completes the task; tapping the card opens Life. Hidden until Life has open tasks.
 */
export async function TodayFocus({
  userId,
  today,
}: {
  userId: string;
  today: IsoDate;
}) {
  const tasks = await getOpenLifeTasks(userId);
  if (tasks.length === 0) return null;
  const { tasks: shown, total } = focusPreview(focusView(tasks, today));

  return (
    <section
      aria-labelledby="today-focus"
      className="relative flex flex-col gap-1.5 rounded-card bg-surface px-4 py-3.5"
    >
      {/* The whole card opens Life; the rings and the visible link sit above it. */}
      <Link
        href="/life"
        tabIndex={-1}
        aria-hidden="true"
        className="absolute inset-0 rounded-card"
      />
      <div className="flex items-center justify-between">
        <h2
          id="today-focus"
          className="text-[11px] font-bold tracking-[0.1em] text-primary-text uppercase"
        >
          {shown.length > 0
            ? `Focus today · ${shown.length} of ${total}`
            : "Focus today"}
        </h2>
        <Link
          href="/life"
          className="relative flex min-h-11 items-center text-[13px] font-semibold text-primary-text"
        >
          Open Life
        </Link>
      </div>
      {shown.length > 0 ? (
        <ul className="flex flex-col">
          {shown.map((task) => {
            const meta = taskMeta(task, today);
            return (
              <li key={task.id} className="flex min-h-11 items-center gap-0.5">
                <CompleteTaskButton
                  taskId={task.id}
                  title={task.title}
                  className="-ml-2.5"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{task.title}</p>
                  {meta ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {meta}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nothing in focus. Star a task or pick today&apos;s 3 in Life.
        </p>
      )}
    </section>
  );
}
