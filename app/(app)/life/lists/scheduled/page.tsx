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
import { TaskItem } from "@/components/life/task-item";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import { dayBlock, monthLabel, taskMeta } from "@/lib/life/format";
import { getOpenLifeTasks } from "@/lib/life/queries";
import { isHiddenScheduled } from "@/lib/rules/gtd/effective-list";
import {
  groupBy,
  scheduledGroup,
  scheduledGroupKey,
} from "@/lib/rules/gtd/lists";

export const metadata: Metadata = { title: "Scheduled · Life" };

/** Scheduled (17d): hidden until their day, grouped by this week, next week, then month. */
export default async function ScheduledPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  preloadTaskSheet(user.id);
  const tasks = (await getOpenLifeTasks(user.id))
    .filter((task) => isHiddenScheduled(task, today))
    .sort(
      (a, b) =>
        (a.showFrom ?? "").localeCompare(b.showFrom ?? "") ||
        a.createdAt.localeCompare(b.createdAt),
    );
  const groups = groupBy(
    tasks,
    (task) =>
      task.showFrom
        ? [scheduledGroupKey(scheduledGroup(task.showFrom, today))]
        : [],
    "",
  );

  return (
    <>
      <LifeSubHeader backHref="/life/lists" backLabel="Lists" />
      <LifeColumn>
        <ListTitle
          title="Scheduled"
          count={tasks.length}
          subtitle="Hidden until their day, then they move to Next and Focus."
        />
        <WithTaskSheet userId={user.id}>
          {groups.length === 0 ? (
            <EmptyState>
              Nothing scheduled. Give a task a &ldquo;Show from&rdquo; day to
              hide it until then.
            </EmptyState>
          ) : (
            groups.map((group, index) => (
              <TaskSection
                key={group.key}
                id={`scheduled-group-${index}`}
                label={groupLabel(group.key, today)}
              >
                {group.items.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    meta={taskMeta(task, today)}
                    leading={
                      task.showFrom ? <DateBlock date={task.showFrom} /> : null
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

function groupLabel(key: string, today: IsoDate): string {
  if (key === scheduledGroupKey({ kind: "this_week" })) return "This week";
  if (key === scheduledGroupKey({ kind: "next_week" })) return "Next week";
  return monthLabel(key, today);
}

function DateBlock({ date }: { date: IsoDate }) {
  const { day, weekday } = dayBlock(date);
  return (
    <span className="flex w-10 shrink-0 flex-col items-center leading-none">
      <span className="font-display text-[22px] font-extrabold">{day}</span>
      <span className="text-[10px] font-bold tracking-[0.08em] text-muted-foreground uppercase">
        {weekday}
      </span>
    </span>
  );
}
