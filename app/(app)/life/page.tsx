import type { Metadata } from "next";

import { CompleteTaskButton } from "@/components/life/complete-task-button";
import { LifeHeader, LifeTitle } from "@/components/life/life-header";
import { preloadTaskSheet, WithTaskSheet } from "@/components/life/life-screen";
import { TaskItem } from "@/components/life/task-item";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import { focusDetail, taskMeta } from "@/lib/life/format";
import { getOpenLifeTasks, type LifeTask } from "@/lib/life/queries";
import { focusView } from "@/lib/rules/gtd/focus";

export const metadata: Metadata = { title: "Focus · Life" };

/** Life's start screen: today's top 3, then everything else on Focus. */
export default async function FocusPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  preloadTaskSheet(user.id);
  const view = focusView(await getOpenLifeTasks(user.id), today);

  return (
    <>
      <LifeHeader user={user} />
      <div className="flex flex-col gap-3.5 md:max-w-2xl">
        <LifeTitle
          title="Top 3"
          subtitle="Do these first. Everything else can wait."
        />
        {view.top3.length > 0 ? (
          <ol className="flex flex-col gap-2.5">
            {view.top3.map((task) => (
              <Top3Card key={task.id} task={task} today={today} />
            ))}
          </ol>
        ) : (
          <p className="rounded-[20px] bg-surface p-4 text-sm text-muted-foreground">
            No top 3 for today yet. Star the tasks that matter, or capture
            something new with +.
          </p>
        )}
      </div>
      {view.also.length > 0 ? (
        <section
          aria-labelledby="also-on-focus"
          className="flex flex-col gap-1 md:max-w-2xl"
        >
          <h2
            id="also-on-focus"
            className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
          >
            Also on Focus · {view.also.length}
          </h2>
          <WithTaskSheet userId={user.id}>
            <ul className="flex flex-col">
              {view.also.map(({ task, reason }) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  meta={focusDetail(task, reason, today)}
                  star
                />
              ))}
            </ul>
          </WithTaskSheet>
        </section>
      ) : null}
    </>
  );
}

function Top3Card({ task, today }: { task: LifeTask; today: IsoDate }) {
  const meta = taskMeta(task, today);
  return (
    <li className="flex items-center gap-3.5 rounded-[20px] bg-primary px-4 py-3.5 text-primary-foreground">
      <span
        aria-hidden="true"
        className="w-6.5 font-display text-5xl leading-none font-extrabold"
      >
        {task.top3Rank}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-tight font-bold break-words">
          {task.title}
        </p>
        {meta ? <p className="mt-0.5 text-[13px] font-medium">{meta}</p> : null}
      </div>
      <CompleteTaskButton taskId={task.id} title={task.title} variant="card" />
    </li>
  );
}
