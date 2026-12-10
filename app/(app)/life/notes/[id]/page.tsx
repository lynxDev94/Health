import { Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown, { type Components } from "react-markdown";

import {
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { dayLabel, tagLabel } from "@/lib/life/format";
import { getLifeNote } from "@/lib/life/queries";

export const metadata: Metadata = { title: "Note · Life" };

/**
 * A note rendered from Markdown on the server. react-markdown never renders raw HTML,
 * and links open in a new tab without the opener.
 */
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
            <Markdown components={MARKDOWN} urlTransform={webLinksOnly}>
              {note.body}
            </Markdown>
          ) : (
            <p className="text-muted-foreground">Empty note.</p>
          )}
        </article>
      </LifeColumn>
    </>
  );
}

/** Only web and mail links; anything else (relative, "//host", other schemes) is dropped. */
function webLinksOnly(url: string): string {
  return /^(https?:|mailto:)/i.test(url) ? url : "";
}

const MARKDOWN: Components = {
  h1: ({ children }) => (
    <h2 className="mt-2 font-display text-2xl font-extrabold uppercase">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h3 className="mt-2 font-display text-xl font-extrabold uppercase">
      {children}
    </h3>
  ),
  h3: ({ children }) => <h4 className="mt-1 font-bold">{children}</h4>,
  ul: ({ children }) => (
    <ul className="flex list-disc flex-col gap-1 pl-5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="flex list-decimal flex-col gap-1 pl-5">{children}</ol>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold text-primary-text underline underline-offset-2"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-track pl-3 text-foreground-soft">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded-cell bg-muted px-1 py-0.5 text-[13px]">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-cell bg-muted p-3">{children}</pre>
  ),
  img: ({ alt }) => <span>{alt}</span>,
};
