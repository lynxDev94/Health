import { Ellipsis } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AddTaskForm } from "@/components/life/add-task-form";
import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
  preloadTaskSheet,
  SearchLink,
  WithTaskSheet,
} from "@/components/life/life-screen";
import { MarkdownBody } from "@/components/life/markdown-body";
import { ProjectLine } from "@/components/life/project-line";
import { ProjectNotes } from "@/components/life/project-notes";
import { SortableTaskSection } from "@/components/life/sortable-task-section";
import { TaskItem } from "@/components/life/task-item";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import {
  LIST_LABELS,
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
} from "@/lib/life/constants";
import { dayBlock, followUpLabel, taskMeta } from "@/lib/life/format";
import {
  countDoneInProject,
  getLifeProjects,
  getOpenLifeTasks,
  type LifeTask,
} from "@/lib/life/queries";
import {
  effectiveList,
  LIFE_LISTS,
  type LifeList,
} from "@/lib/rules/gtd/effective-list";
import { projectStats } from "@/lib/rules/gtd/lists";

export const metadata: Metadata = { title: "Project · Life" };

/** A project (18b): its notes, open tasks by list, and "Add task to …". */
export default async function ProjectPage({
  params,
}: PageProps<"/life/projects/[id]">) {
  const { id } = await params;
  const user = await requireAppUser();
  const today = userToday(user);
  preloadTaskSheet(user.id);
  const [projects, open] = await Promise.all([
    getLifeProjects(user.id),
    getOpenLifeTasks(user.id),
  ]);
  const project = projects.find((p) => p.id === id);
  if (!project) notFound();
  const done = await countDoneInProject(user.id, project.id);

  const tasks = open.filter((task) => task.projectId === project.id);
  const stats = projectStats(tasks, done, project.status, today);
  const byList = LIFE_LISTS.map((list) => ({
    list,
    tasks: tasks.filter((task) => effectiveList(task, today) === list),
  })).filter((group) => group.tasks.length > 0);

  return (
    <>
      <LifeSubHeader
        backHref="/life/projects"
        backLabel="Projects"
        actions={
          <>
            <Link
              href={`/life/projects/${project.id}/edit`}
              aria-label="Project options"
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-muted pr-4 pl-3 text-[15px] font-semibold"
            >
              <Ellipsis size={20} aria-hidden="true" />
              Options
            </Link>
            <SearchLink />
          </>
        }
      />
      <LifeColumn>
        <div className="flex flex-col gap-1.5">
          <ListTitle title={project.name} />
          <p className="text-[13px] font-semibold text-primary-text">
            {PROJECT_STATUS_LABELS[project.status]}
          </p>
          <ProjectLine project={project} stats={stats} today={today} />
          <ProjectNotes
            projectId={project.id}
            notes={project.notes}
            rendered={
              project.notes ? (
                <MarkdownBody>{project.notes}</MarkdownBody>
              ) : null
            }
          />
        </div>
        <WithTaskSheet userId={user.id}>
          {byList.map(({ list, tasks: listTasks }) => (
            <SortableTaskSection
              key={list}
              id={`project-${list}`}
              label={`${sectionLabel(list, project.status)} · ${listTasks.length}`}
              groupLabel={LIST_LABELS[list]}
              items={listTasks.map((task) => ({
                id: task.id,
                title: task.title,
                node: (
                  <TaskItem
                    bare
                    task={task}
                    meta={projectTaskMeta(task, today)}
                    star={list === "next"}
                  />
                ),
              }))}
            />
          ))}
        </WithTaskSheet>
        <AddTaskForm projectId={project.id} projectName={project.name} />
      </LifeColumn>
    </>
  );
}

/** A paused project's Next tasks wait out of Next, so their heading says so. */
function sectionLabel(list: LifeList, status: ProjectStatus): string {
  return list === "next" && status !== "active"
    ? `${LIST_LABELS[list]} (paused)`
    : LIST_LABELS[list];
}

function projectTaskMeta(task: LifeTask, today: IsoDate): string {
  const own = { ...task, projectName: null };
  if (task.list === "waiting")
    return [
      task.waitingFor,
      task.followUpDate ? followUpLabel(task.followUpDate, today) : null,
    ]
      .filter(Boolean)
      .join(" · ");
  if (task.list === "scheduled" && task.showFrom) {
    const { day, weekday } = dayBlock(task.showFrom);
    return [`from ${weekday} ${day}`, taskMeta(own, today)]
      .filter(Boolean)
      .join(" · ");
  }
  return taskMeta(own, today);
}
