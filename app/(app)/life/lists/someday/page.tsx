import type { Metadata } from "next";

import {
  EmptyState,
  LifeColumn,
  LifeSubHeader,
  ListTitle,
  preloadTaskSheet,
  TaskSection,
  WithTaskSheet,
} from "@/components/life/life-screen";
import { MoveToNextButton } from "@/components/life/task-actions";
import { TaskItem } from "@/components/life/task-item";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { taskMeta } from "@/lib/life/format";
import { getOpenLifeTasks } from "@/lib/life/queries";
import { effectiveList } from "@/lib/rules/gtd/effective-list";
import { groupBy } from "@/lib/rules/gtd/lists";

export const metadata: Metadata = { title: "Someday · Life" };

/** Someday (17e): not now, grouped by project, each with "→ Next". */
export default async function SomedayPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  preloadTaskSheet(user.id);
  const tasks = (await getOpenLifeTasks(user.id)).filter(
    (task) => effectiveList(task, today) === "someday",
  );
  const names = new Map(
    tasks.map((task) => [task.projectId, task.projectName]),
  );
  const groups = groupBy(
    tasks,
    (task) => (task.projectId ? [task.projectId] : []),
    "",
  );

  return (
    <>
      <LifeSubHeader backHref="/life/lists" backLabel="Lists" />
      <LifeColumn>
        <ListTitle
          title="Someday"
          count={tasks.length}
          subtitle="Not now, not forgotten. Skimmed in the weekly review."
        />
        <WithTaskSheet userId={user.id}>
          {groups.length === 0 ? (
            <EmptyState>
              Nothing for someday. Park ideas here so they stop nagging you.
            </EmptyState>
          ) : (
            groups.map((group, index) => (
              <TaskSection
                key={group.key || "none"}
                id={`someday-group-${index}`}
                label={(group.key && names.get(group.key)) || "No project"}
              >
                {group.items.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    meta={taskMeta({ ...task, projectName: null }, today)}
                    trailing={
                      <MoveToNextButton taskId={task.id} title={task.title} />
                    }
                  />
                ))}
              </TaskSection>
            ))
          )}
        </WithTaskSheet>
      </LifeColumn>
    </>
  );
}
