import type { Metadata } from "next";

import { AreaEditor } from "@/components/life/area-editor";
import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { requireAppUser } from "@/lib/auth/session";
import { getLifeAreas, getLifeProjects } from "@/lib/life/queries";

export const metadata: Metadata = { title: "Edit areas · Life" };

/** Edit areas (21c): order, rename, recolour, delete. */
export default async function EditAreasPage() {
  const user = await requireAppUser();
  const [areas, projects] = await Promise.all([
    getLifeAreas(user.id),
    getLifeProjects(user.id),
  ]);
  const counts = Map.groupBy(projects, (project) => project.areaId);

  return (
    <>
      <LifeSubHeader
        backHref="/life/projects"
        backLabel="Projects"
        actions={null}
      />
      <LifeColumn>
        <ListTitle title="Edit areas" />
        <AreaEditor
          areas={areas.map((area) => ({
            ...area,
            projects: counts.get(area.id)?.length ?? 0,
          }))}
        />
      </LifeColumn>
    </>
  );
}
