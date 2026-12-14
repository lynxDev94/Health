import type { Metadata } from "next";
import Link from "next/link";

import { SegmentLink } from "@/components/food/food-log-tabs";
import {
  EmptyState,
  LifeColumn,
  LifeSubHeader,
  ListTitle,
  preloadTaskSheet,
  TaskSection,
  WithTaskSheet,
} from "@/components/life/life-screen";
import { TagFilter } from "@/components/life/tag-filter";
import { SortableTaskSection } from "@/components/life/sortable-task-section";
import { TaskItem } from "@/components/life/task-item";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import { COMPLETED_DAYS } from "@/lib/life/constants";
import { tagLabel, taskMeta } from "@/lib/life/format";
import { nextHref, type NextQuery, parseNextQuery } from "@/lib/life/next-href";
import {
  getCompletedLifeTasks,
  getLifeProjects,
  getLifeTags,
  getOpenLifeTasks,
  type LifeProject,
  type LifeTask,
} from "@/lib/life/queries";
import { countsAsNext } from "@/lib/rules/gtd/effective-list";
import { groupBy, groupByProject } from "@/lib/rules/gtd/lists";

export const metadata: Metadata = { title: "Next · Life" };

/**
 * Next (17b): what can be done now, grouped by project or by tag, filtered by tags
 * (?tags=), with the last two weeks' done tasks on request (?done=1). Tasks of a Someday
 * or Done project stay out until it is active again.
 */
export default async function NextPage({
  searchParams,
}: PageProps<"/life/lists/next">) {
  const user = await requireAppUser();
  const today = userToday(user);
  preloadTaskSheet(user.id);
  const query = parseNextQuery(await searchParams);
  const [open, tags, projects, completed] = await Promise.all([
    getOpenLifeTasks(user.id),
    getLifeTags(user.id),
    getLifeProjects(user.id),
    query.done
      ? getCompletedLifeTasks(user.id, daysAgo(COMPLETED_DAYS))
      : Promise.resolve([]),
  ]);

  const onNext = (task: LifeTask) => countsAsNext(task, today);
  const matches = (task: LifeTask) =>
    query.tags.length === 0 ||
    task.tags.some((tag) => query.tags.includes(tag.toLowerCase()));
  const tasks = open.filter((task) => onNext(task) && matches(task));
  const done = completed.filter((task) => onNext(task) && matches(task));
  const groups = groupTasks(tasks, projects, query);

  return (
    <>
      <LifeSubHeader backHref="/life/lists" backLabel="Lists" />
      <LifeColumn>
        <ListTitle title="Next" count={tasks.length} />
        <div className="flex items-center gap-2">
          <TagFilter tags={tags.map((tag) => tag.name)} query={query} />
          <nav aria-label="Group by">
            <ul className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
              <li>
                <SegmentLink
                  href={nextHref({ ...query, group: "project" })}
                  current={query.group === "project"}
                >
                  Project
                </SegmentLink>
              </li>
              <li>
                <SegmentLink
                  href={nextHref({ ...query, group: "tag" })}
                  current={query.group === "tag"}
                >
                  Tag
                </SegmentLink>
              </li>
            </ul>
          </nav>
        </div>

        <WithTaskSheet userId={user.id}>
          {groups.length === 0 ? (
            <EmptyState>
              {query.tags.length > 0
                ? "Nothing to do with these tags."
                : "Nothing in Next. Move tasks here from the Inbox or Someday."}
            </EmptyState>
          ) : (
            groups.map((group, index) => (
              <SortableTaskSection
                key={group.key}
                id={`next-group-${index}`}
                label={group.label}
                groupLabel={group.label}
                items={group.items.map((task) => ({
                  id: task.id,
                  title: task.title,
                  node: (
                    <TaskItem
                      bare
                      task={task}
                      meta={rowMeta(task, query, today)}
                      star
                    />
                  ),
                }))}
              />
            ))
          )}
          {done.length > 0 ? (
            <TaskSection
              id="next-done"
              label={`Done · last ${COMPLETED_DAYS} days`}
            >
              {done.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  meta={taskMeta(task, today)}
                />
              ))}
            </TaskSection>
          ) : null}
        </WithTaskSheet>

        <Link
          href={nextHref({ ...query, done: !query.done })}
          className="flex min-h-11 items-center self-start text-[13px] font-semibold text-muted-foreground"
        >
          {query.done ? "Hide completed" : "Show completed"}
        </Link>
      </LifeColumn>
    </>
  );
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

type Group = { key: string; label: string; items: LifeTask[] };

function groupTasks(
  tasks: LifeTask[],
  projects: LifeProject[],
  query: NextQuery,
): Group[] {
  if (query.group === "tag") {
    return groupBy(tasks, (task) => task.tags, "").map(({ key, items }) => ({
      key: key ? `tag:${key}` : "none",
      label: key ? tagLabel(key) : "No tag",
      items,
    }));
  }
  return groupByProject(tasks, projects).map(({ projectId, items }) => ({
    key: projectId ?? "none",
    label: (projectId && items[0]?.projectName) || "No project",
    items,
  }));
}

/** Under a project heading the project name is redundant; under a tag, the tag is. */
function rowMeta(task: LifeTask, query: NextQuery, today: IsoDate): string {
  if (query.group === "project")
    return taskMeta({ ...task, projectName: null }, today);
  return taskMeta({ ...task, tags: [] }, today);
}
