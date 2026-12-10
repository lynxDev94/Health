import type { Metadata } from "next";

import { LifeHeader, LifeTitle } from "@/components/life/life-header";
import { TaskRow } from "@/components/life/task-row";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getOpenLifeTasks } from "@/lib/life/queries";
import {
  effectiveList,
  LIFE_LISTS,
  type LifeList,
} from "@/lib/rules/gtd/effective-list";

export const metadata: Metadata = { title: "Lists · Life" };

const LIST_LABELS: Record<LifeList, string> = {
  inbox: "Inbox",
  next: "Next",
  waiting: "Waiting",
  scheduled: "Scheduled",
  someday: "Someday",
};

/** Every open task by list. The lists hub and the list screens replace this (Life L2). */
export default async function ListsPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  const tasks = await getOpenLifeTasks(user.id);
  const groups = LIFE_LISTS.map((list) => ({
    list,
    tasks: tasks.filter((task) => effectiveList(task, today) === list),
  })).filter((group) => group.tasks.length > 0);

  return (
    <>
      <LifeHeader user={user} />
      <div className="flex flex-col gap-6 md:max-w-2xl">
        <LifeTitle title="Lists" />
        {groups.length === 0 ? (
          <p className="rounded-[20px] bg-surface p-4 text-sm text-muted-foreground">
            Nothing here yet. Tap + to capture whatever is on your mind.
          </p>
        ) : (
          groups.map(({ list, tasks: listTasks }) => (
            <section
              key={list}
              aria-labelledby={`list-${list}`}
              className="flex flex-col gap-1"
            >
              <h2
                id={`list-${list}`}
                className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
              >
                {LIST_LABELS[list]} · {listTasks.length}
              </h2>
              <ul className="flex flex-col">
                {listTasks.map((task) => (
                  <TaskRow key={task.id} task={task} today={today} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </>
  );
}
