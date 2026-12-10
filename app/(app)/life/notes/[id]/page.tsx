import { Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { MarkdownBody } from "@/components/life/markdown-body";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { dayLabel, tagLabel } from "@/lib/life/format";
import { getLifeNote } from "@/lib/life/queries";

export const metadata: Metadata = { title: "Note · Life" };

/** A note rendered from Markdown on the server (MarkdownBody). */
export default async function NotePage({
  params,
}: PageProps<"/life/notes/[id]">) {
  const { id } = await params;
  const user = await requireAppUser();
  const note = await getLifeNote(user.id, id);
  if (!note) notFound();
  const today = userToday(user);
  const edited = dayLabel(userToday(user, new Date(note.updatedAt)), today);
  const meta = [note.projectName, ...note.tags.map(tagLabel)].filter(Boolean);

  return (
    <>
      <LifeSubHeader
        backHref="/life/notes"
        backLabel="Notes"
        actions={
          <Link
            href={`/life/notes/${note.id}/edit`}
            aria-label="Edit note"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
          >
            <Pencil size={18} aria-hidden="true" />
          </Link>
        }
      />
      <LifeColumn>
        <div className="flex flex-col gap-1">
          <ListTitle title={note.title} />
          <p className="text-xs text-muted-foreground">
            Edited {edited}
            {meta.length > 0 ? ` · ${meta.join(" · ")}` : ""}
          </p>
        </div>
        <article className="flex flex-col gap-3 text-[15px] leading-relaxed break-words">
          {note.body.trim() ? (
            <MarkdownBody>{note.body}</MarkdownBody>
          ) : (
            <p className="text-muted-foreground">Empty note.</p>
          )}
        </article>
      </LifeColumn>
    </>
  );
}
