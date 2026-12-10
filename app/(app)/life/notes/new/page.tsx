import type { Metadata } from "next";

import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { NoteForm } from "@/components/life/note-form";
import { requireAppUser } from "@/lib/auth/session";
import { getLifeProjects, getLifeTags } from "@/lib/life/queries";

import { saveNote } from "../actions";

export const metadata: Metadata = { title: "New note · Life" };

export default async function NewNotePage() {
  const user = await requireAppUser();
  const [projects, tags] = await Promise.all([
    getLifeProjects(user.id),
    getLifeTags(user.id),
  ]);
  return (
    <>
      <LifeSubHeader backHref="/life/notes" backLabel="Notes" actions={null} />
      <LifeColumn>
        <ListTitle title="New note" />
        <NoteForm
          action={saveNote.bind(null, null)}
          projects={projects.filter((p) => p.status !== "done")}
          tags={tags}
        />
      </LifeColumn>
    </>
  );
}
