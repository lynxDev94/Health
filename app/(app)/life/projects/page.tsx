import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { LifeHeader, LifeTitle } from "@/components/life/life-header";
import { DeletedProjectToast } from "@/components/life/deleted-project-toast";
import { LifeColumn } from "@/components/life/life-screen";
import { ProjectLine } from "@/components/life/project-line";
import { ProjectsBoard } from "@/components/life/projects-board";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import { readAreaFilter } from "@/lib/life/area-filter-cookie";
import { PROJECT_STATUSES, type ProjectStatus } from "@/lib/life/constants";
import {
  countDoneInProject,
  getDeletedProjectName,
  getLifeAreas,
  getLifeProjects,
  getOpenLifeTasks,
  type LifeProject,
} from "@/lib/life/queries";
import { type ProjectStats, projectStats } from "@/lib/rules/gtd/lists";

export const metadata: Metadata = { title: "Projects · Life" };

/**
 * Projects (18a, 21a): area tiles that filter, Active / Someday / Done tabs, and each
 * project with its next actions and progress, in the user's order.
 */
export default async function ProjectsPage({
  searchParams,
}: PageProps<"/life/projects">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const { status: param, deleted } = await searchParams;
  const status = parseStatus(param);
  const [areas, projects, open, deletedName, filter] = await Promise.all([
    getLifeAreas(user.id),
    getLifeProjects(user.id),
    getOpenLifeTasks(user.id),
    typeof deleted === "string"
      ? getDeletedProjectName(user.id, deleted)
      : null,
    readAreaFilter(),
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
        <ProjectsBoard
          areas={areas}
          initialFilter={filter}
          status={status}
          projects={projects.map((project) => ({
            id: project.id,
            name: project.name,
            status: project.status,
            areaId: project.areaId,
          }))}
          cards={shown.map((project, index) => {
            const stats = projectStats(
              openByProject.get(project.id) ?? [],
              doneCounts[index] ?? 0,
              project.status,
              today,
            );
            return {
              id: project.id,
              name: project.name,
              areaId: project.areaId,
              next: stats.next,
              node: (
                <ProjectCard project={project} stats={stats} today={today} />
              ),
            };
          })}
        />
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
  );
}
