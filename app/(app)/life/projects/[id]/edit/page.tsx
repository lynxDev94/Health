import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeleteProjectButton } from "@/components/life/delete-project-button";
import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { ProjectForm } from "@/components/life/project-form";
import { requireAppUser } from "@/lib/auth/session";
import { getLifeProjects } from "@/lib/life/queries";

import { updateProject } from "../../actions";

export const metadata: Metadata = { title: "Project options · Life" };

export default async function EditProjectPage({
  params,
}: PageProps<"/life/projects/[id]/edit">) {
  const { id } = await params;
  const user = await requireAppUser();
  const project = (await getLifeProjects(user.id)).find((p) => p.id === id);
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
        <ProjectForm
          action={updateProject.bind(null, project.id)}
          project={project}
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
