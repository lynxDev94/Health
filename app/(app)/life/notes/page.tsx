import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { SearchIcon } from "@/components/icons";
import {
  EmptyState,
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { inputClass } from "@/components/ui/field";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import { dayLabel, tagLabel } from "@/lib/life/format";
import { notePreview } from "@/lib/life/note-preview";
import {
  countLifeNotes,
  getLifeNotes,
  type LifeNote,
} from "@/lib/life/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notes · Life" };

/** Notes (17f): reference material, last edited first, searchable. */
export default async function NotesPage({
  searchParams,
}: PageProps<"/life/notes">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, 100) : "";
  const [notes, total] = await Promise.all([
    getLifeNotes(user.id, query),
    query ? null : countLifeNotes(user.id),
  ]);
  const dayOf = (note: LifeNote) => userToday(user, new Date(note.updatedAt));

  return (
    <>
      <LifeSubHeader
        backHref="/life/lists"
        backLabel="Lists"
        actions={
          <Link
            href="/life/notes/new"
            aria-label="New note"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            <Plus size={22} aria-hidden="true" />
          </Link>
        }
      />
      <LifeColumn>
        <ListTitle title="Notes" count={total ?? undefined} />
        <form role="search" action="/life/notes" className="relative">
          <label htmlFor="notes-search" className="sr-only">
            Search notes
          </label>
          <SearchIcon
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="notes-search"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search notes"
            enterKeyHint="search"
            className={cn(inputClass, "pl-10")}
          />
        </form>
        {notes.length === 0 ? (
          <EmptyState>
            {query
              ? "No notes match."
              : "No notes yet. Keep reference stuff here: measurements, ideas, lists."}
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {notes.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                day={dayOf(note)}
                today={today}
              />
            ))}
          </ul>
        )}
      </LifeColumn>
    </>
  );
}

function NoteCard({
  note,
  day,
  today,
}: {
  note: LifeNote;
  day: IsoDate;
  today: IsoDate;
}) {
  const preview = notePreview(note.body);
  const meta = [note.projectName, ...note.tags.map(tagLabel)]
    .filter(Boolean)
    .join(" · ");
  return (
    <li>
      <Link
        href={`/life/notes/${note.id}`}
        className="flex flex-col gap-1 rounded-[18px] bg-surface px-4 py-3"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 text-[16px] font-bold break-words">
            {note.title}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground capitalize">
            {dayLabel(day, today)}
          </span>
        </span>
        {preview ? (
          <span className="line-clamp-2 text-[13px] text-foreground-soft">
            {preview}
          </span>
        ) : null}
        {meta ? (
          <span className="text-xs text-muted-foreground">{meta}</span>
        ) : null}
      </Link>
    </li>
  );
}
