import type { IsoDate } from "@/lib/dates/iso-date";
import { taskMeta } from "@/lib/life/format";
import type { LifeTask } from "@/lib/life/queries";

import { CompleteTaskButton } from "./complete-task-button";

/** A task in a list: the ring, the title and its project/due/tag line. */
export function TaskRow({
  task,
  today,
  detail,
}: {
  task: LifeTask;
  today: IsoDate;
  /** replaces the usual meta line (e.g. "due today" on Focus) */
  detail?: string;
}) {
  const meta = detail ?? taskMeta(task, today);
  return (
    <li className="flex min-h-14 items-center gap-1 border-b border-border py-1 last:border-b-0">
      <CompleteTaskButton
        taskId={task.id}
        title={task.title}
        className="-ml-2.5"
      />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold break-words">{task.title}</p>
        {meta ? (
          <p className="truncate text-[13px] text-muted-foreground">{meta}</p>
        ) : null}
      </div>
    </li>
  );
}
