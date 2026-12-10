import { ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { SegmentLink } from "@/components/food/food-log-tabs";
import { LifeHeader, LifeTitle } from "@/components/life/life-header";
import { DeletedProjectToast } from "@/components/life/deleted-project-toast";
import { EmptyState, LifeColumn } from "@/components/life/life-screen";
import { ProjectLine } from "@/components/life/project-line";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUSES,
  type ProjectStatus,
} from "@/lib/life/constants";
import {
  countDoneInProject,
  getDeletedProjectName,
  getLifeProjects,
  getOpenLifeTasks,
  type LifeProject,
} from "@/lib/life/queries";
import { type ProjectStats, projectStats } from "@/lib/rules/gtd/lists";

export const metadata: Metadata = { title: "Projects · Life" };

/** Projects (18a): Active, Someday and Done tabs; each with next actions and progress. */
export default async function ProjectsPage({
  searchParams,
}: PageProps<"/life/projects">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const { status: param, deleted } = await searchParams;
  const status = parseStatus(param);
  const [projects, open, deletedName] = await Promise.all([
    getLifeProjects(user.id),
    getOpenLifeTasks(user.id),
    typeof deleted === "string"
      ? getDeletedProjectName(user.id, deleted)
      : null,
  ]);
  const openByProject = Map.groupBy(
    open.filter((task) => task.projectId !== null),
    (task) => task.projectId,
  );
  const shown = projects.filter((project) => project.status === status);
  // A count per project shown (in parallel), not every done task's row.
  const doneCounts = await Promise.all(
    shown.map((project) => countDoneInProject(user.id, project.id)),
  );

  return (
    <>
      <LifeHeader user={user} />
      {typeof deleted === "string" && deletedName ? (
        <DeletedProjectToast projectId={deleted} name={deletedName} />
      ) : null}
      <LifeColumn>
        <LifeTitle title="Projects" />
        <nav aria-label="Project status">
          <ul className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
            {PROJECT_STATUSES.map((option) => (
              <li key={option}>
                <SegmentLink
                  href={
                    option === "active"
                      ? "/life/projects"
                      : `/life/projects?status=${option}`
                  }
                  current={option === status}
                >
                  {PROJECT_STATUS_LABELS[option]}{" "}
                  {projects.filter((p) => p.status === option).length}
                </SegmentLink>
              </li>
            ))}
          </ul>
        </nav>
        {shown.length === 0 ? (
          <EmptyState>
            {status === "active"
              ? "No active projects. A project is any outcome that takes more than one step."
              : `No ${PROJECT_STATUS_LABELS[status].toLowerCase()} projects.`}
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {shown.map((project, index) => (
              <ProjectCard
                key={project.id}
                project={project}
                stats={projectStats(
                  openByProject.get(project.id) ?? [],
                  doneCounts[index] ?? 0,
                  project.status,
                  today,
                )}
                today={today}
              />
            ))}
          </ul>
        )}
        <Link
          href="/life/projects/new"
          className="flex h-13 items-center justify-center gap-2 rounded-button border border-track text-[15px] font-semibold"
        >
          <Plus size={18} aria-hidden="true" />
          New project
        </Link>
      </LifeColumn>
    </>
  );
}

function parseStatus(value: string | string[] | undefined): ProjectStatus {
  return PROJECT_STATUSES.find((status) => status === value) ?? "active";
}

function ProjectCard({
  project,
  stats,
  today,
}: {
  project: LifeProject;
  stats: ProjectStats;
  today: IsoDate;
}) {
  return (
    <li>
      <Link
        href={`/life/projects/${project.id}`}
        className="flex min-h-16 items-center gap-3 rounded-[18px] bg-surface px-4 py-3"
      >
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold break-words">{project.name}</p>
          <ProjectLine project={project} stats={stats} today={today} />
        </div>
        <ChevronRight
          size={20}
          aria-hidden="true"
          className="shrink-0 text-muted-foreground"
        />
      </Link>
    </li>
  );
}
