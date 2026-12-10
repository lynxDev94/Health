import type { Metadata } from "next";

import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { ProjectForm } from "@/components/life/project-form";
import { requireAppUser } from "@/lib/auth/session";

import { createProject } from "../actions";

export const metadata: Metadata = { title: "New project · Life" };

export default async function NewProjectPage() {
  await requireAppUser();
  return (
    <>
      <LifeSubHeader
        backHref="/life/projects"
        backLabel="Projects"
        actions={null}
      />
      <LifeColumn>
        <ListTitle title="New project" />
        <ProjectForm action={createProject} />
      </LifeColumn>
    </>
  );
}
