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
import { NudgeButton } from "@/components/life/task-actions";
import { TaskItem } from "@/components/life/task-item";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import { followUpLabel, waitingAge } from "@/lib/life/format";
import { getOpenLifeTasks, type LifeTask } from "@/lib/life/queries";
import { effectiveList } from "@/lib/rules/gtd/effective-list";
import { followUpState } from "@/lib/rules/gtd/lists";

export const metadata: Metadata = { title: "Waiting · Life" };

/** Waiting (17c): blocked on someone; Nudge shows once the follow-up day has come. */
export default async function WaitingPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  preloadTaskSheet(user.id);
  const tasks = (await getOpenLifeTasks(user.id))
    .filter((task) => effectiveList(task, today) === "waiting")
    .sort(byFollowUp);
  const due = tasks.filter(
    (task) => followUpState(task.followUpDate, today) === "due",
  );
  const ageOf = (task: LifeTask) =>
    task.waitingSince
      ? waitingAge(userToday(user, new Date(task.waitingSince)), today)
      : null;
  const later = tasks.filter(
    (task) => followUpState(task.followUpDate, today) !== "due",
  );

  return (
    <>
      <LifeSubHeader backHref="/life/lists" backLabel="Lists" />
      <LifeColumn>
        <ListTitle
          title="Waiting"
          count={tasks.length}
          subtitle="Blocked on someone else. Follow up when the date comes."
        />
        <WithTaskSheet userId={user.id}>
          {tasks.length === 0 ? (
            <EmptyState>
              Nothing to wait for. When you hand something off, move it here
              with a follow-up date.
            </EmptyState>
          ) : null}
          {due.length > 0 ? (
            <TaskSection id="waiting-due" label="Follow up today">
              {due.map((task) => (
                <WaitingItem
                  key={task.id}
                  task={task}
                  today={today}
                  age={ageOf(task)}
                  due
                />
              ))}
            </TaskSection>
          ) : null}
          {later.length > 0 ? (
            <TaskSection id="waiting-later" label="Later">
              {later.map((task) => (
                <WaitingItem
                  key={task.id}
                  task={task}
                  today={today}
                  age={ageOf(task)}
                />
              ))}
            </TaskSection>
          ) : null}
        </WithTaskSheet>
      </LifeColumn>
    </>
  );
}

/** Follow-up date first (none last), then oldest first. */
function byFollowUp(a: LifeTask, b: LifeTask): number {
  const left = a.followUpDate ?? "9999-12-31";
  const right = b.followUpDate ?? "9999-12-31";
  return left.localeCompare(right) || a.createdAt.localeCompare(b.createdAt);
}

function WaitingItem({
  task,
  today,
  age,
  due = false,
}: {
  task: LifeTask;
  today: IsoDate;
  /** "5 days" since it went into Waiting */
  age: string | null;
  due?: boolean;
}) {
  const meta = [
    task.waitingFor,
    age,
    task.projectName,
    task.followUpDate ? followUpLabel(task.followUpDate, today) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <TaskItem
      task={task}
      meta={meta}
      leading={<Initial name={task.waitingFor} />}
      trailing={
        due ? (
          <NudgeButton
            taskId={task.id}
            title={task.title}
            waitingFor={task.waitingFor}
          />
        ) : null
      }
    />
  );
}

/** The waited-on person's initial, like an avatar. */
function Initial({ name }: { name: string | null }) {
  const initial = name?.trim().charAt(0).toUpperCase() ?? "";
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-[13px] font-bold text-foreground-soft"
    >
      {initial || "?"}
    </span>
  );
}
