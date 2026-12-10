import type { Metadata } from "next";

import { InboxProcessor } from "@/components/life/inbox-processor";
import { LifeColumn, LifeSubHeader } from "@/components/life/life-screen";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import {
  getLifeProjects,
  getLifeTags,
  getOpenLifeTasks,
  type LifeTask,
} from "@/lib/life/queries";
import { effectiveList } from "@/lib/rules/gtd/effective-list";

export const metadata: Metadata = { title: "Process inbox · Life" };

/** Inbox processing (19b): oldest first, one at a time. */
export default async function ProcessInboxPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  const [open, projects, tags] = await Promise.all([
    getOpenLifeTasks(user.id),
    getLifeProjects(user.id),
    getLifeTags(user.id),
  ]);
  const inbox = open
    .filter((task) => effectiveList(task, today) === "inbox")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const when = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: user.timezone,
  });
  const captured = Object.fromEntries(
    inbox.map((task: LifeTask) => [
      task.id,
      `Captured ${when.format(new Date(task.createdAt))}${
        task.source === "shortcut" ? " · via Siri" : ""
      }`,
    ]),
  );

  return (
    <>
      <LifeSubHeader
        backHref="/life/lists/inbox"
        backLabel="Inbox"
        actions={null}
      />
      <LifeColumn>
        <InboxProcessor
          tasks={inbox}
          projects={projects
            .filter((project) => project.status !== "done")
            .map(({ id, name }) => ({ id, name }))}
          tags={tags}
          captured={captured}
          today={today}
        />
      </LifeColumn>
    </>
  );
}
