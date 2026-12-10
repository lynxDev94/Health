import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeleteProjectButton } from "@/components/life/delete-project-button";
import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { MoveProject } from "@/components/life/move-project";
import { ProjectForm } from "@/components/life/project-form";
import { requireAppUser } from "@/lib/auth/session";
import { readAreaFilter } from "@/lib/life/area-filter-cookie";
import { getLifeAreas, getLifeProjects } from "@/lib/life/queries";

import { updateProject } from "../../actions";

export const metadata: Metadata = { title: "Project options · Life" };

export default async function EditProjectPage({
  params,
}: PageProps<"/life/projects/[id]/edit">) {
  const { id } = await params;
  const user = await requireAppUser();
  const [areas, projects, filter] = await Promise.all([
    getLifeAreas(user.id),
    getLifeProjects(user.id),
    readAreaFilter(),
  ]);
  const project = projects.find((p) => p.id === id);
  if (!project) notFound();

  return (
    <>
      <LifeSubHeader
        backHref={`/life/projects/${project.id}`}
        backLabel={project.name}
        actions={null}
      />
      <LifeColumn>
        <ListTitle title="Project options" />
        <MoveProject
          projectId={project.id}
          projectName={project.name}
          projects={projects.map((p) => ({
            id: p.id,
            status: p.status,
            areaId: p.areaId,
          }))}
          areas={areas.map((a) => ({ id: a.id, name: a.name }))}
          filter={filter}
        />
        <ProjectForm
          action={updateProject.bind(null, project.id)}
          project={project}
          areas={areas}
        >
          <DeleteProjectButton
            projectId={project.id}
            projectName={project.name}
          />
        </ProjectForm>
      </LifeColumn>
    </>
  );
}
