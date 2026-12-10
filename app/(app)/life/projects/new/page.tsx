import type { Metadata } from "next";

import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { ProjectForm } from "@/components/life/project-form";
import { requireAppUser } from "@/lib/auth/session";
import { getLifeAreas } from "@/lib/life/queries";

import { createProject } from "../actions";

export const metadata: Metadata = { title: "New project · Life" };

/** New project; ?area=<id> (New project in <Area>) picks that area. */
export default async function NewProjectPage({
  searchParams,
}: PageProps<"/life/projects/new">) {
  const user = await requireAppUser();
  const [areas, { area }] = await Promise.all([
    getLifeAreas(user.id),
    searchParams,
  ]);
  const defaultAreaId = areas.find((a) => a.id === area)?.id ?? null;
  return (
    <>
      <LifeSubHeader
        backHref="/life/projects"
        backLabel="Projects"
        actions={null}
      />
      <LifeColumn>
        <ListTitle title="New project" />
        <ProjectForm
          action={createProject}
          areas={areas}
          defaultAreaId={defaultAreaId}
        />
      </LifeColumn>
    </>
  );
}
