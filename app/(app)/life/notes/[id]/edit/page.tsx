import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeleteNoteButton } from "@/components/life/delete-note-button";
import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { NoteForm } from "@/components/life/note-form";
import { requireAppUser } from "@/lib/auth/session";
import { getLifeNote, getLifeProjects, getLifeTags } from "@/lib/life/queries";

import { saveNote } from "../../actions";

export const metadata: Metadata = { title: "Edit note · Life" };

export default async function EditNotePage({
  params,
}: PageProps<"/life/notes/[id]/edit">) {
  const { id } = await params;
  const user = await requireAppUser();
  const [note, projects, tags] = await Promise.all([
    getLifeNote(user.id, id),
    getLifeProjects(user.id),
    getLifeTags(user.id),
  ]);
  if (!note) notFound();

  return (
    <>
      <LifeSubHeader
        backHref={`/life/notes/${note.id}`}
        backLabel={note.title}
        actions={null}
      />
      <LifeColumn>
        <ListTitle title="Edit note" />
        <NoteForm
          action={saveNote.bind(null, note.id)}
          note={note}
          projects={projects.filter(
            (p) => p.status !== "done" || p.id === note.projectId,
          )}
          tags={tags}
        >
          <DeleteNoteButton noteId={note.id} title={note.title} />
        </NoteForm>
      </LifeColumn>
    </>
  );
}
