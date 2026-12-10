import type { Metadata } from "next";
import Link from "next/link";

import {
  EmptyState,
  LifeColumn,
  LifeSubHeader,
  ListTitle,
  preloadTaskSheet,
  WithTaskSheet,
} from "@/components/life/life-screen";
import { TaskItem } from "@/components/life/task-item";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { taskMeta } from "@/lib/life/format";
import { getOpenLifeTasks } from "@/lib/life/queries";
import { effectiveList } from "@/lib/rules/gtd/effective-list";

export const metadata: Metadata = { title: "Inbox · Life" };

/** Inbox: everything captured and not yet sorted. Open a task to give it a list. */
export default async function InboxPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  preloadTaskSheet(user.id);
  const tasks = (await getOpenLifeTasks(user.id)).filter(
    (task) => effectiveList(task, today) === "inbox",
  );

  return (
    <>
      <LifeSubHeader backHref="/life/lists" backLabel="Lists" />
      <LifeColumn>
        <ListTitle
          title="Inbox"
          count={tasks.length}
          subtitle="Captured, not sorted yet. Give each one a place."
        />
        {tasks.length > 0 ? (
          <Link
            href="/life/lists/inbox/process"
            className="flex h-14 items-center justify-center rounded-button bg-primary font-display text-xl font-bold tracking-[0.04em] text-primary-foreground uppercase"
          >
            Process one by one
          </Link>
        ) : null}
        <WithTaskSheet userId={user.id}>
          {tasks.length === 0 ? (
            <EmptyState>Inbox zero. Capture anything with +.</EmptyState>
          ) : (
            <ul className="flex flex-col">
              {tasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  meta={taskMeta(task, today)}
                />
              ))}
            </ul>
          )}
        </WithTaskSheet>
      </LifeColumn>
    </>
  );
}
