import type { Metadata } from "next";
import Link from "next/link";

import { SearchIcon } from "@/components/icons";
import {
  EmptyState,
  GroupLabel,
  LifeColumn,
  LifeSubHeader,
  ListTitle,
  TaskSection,
  WithTaskSheet,
} from "@/components/life/life-screen";
import { TaskItem } from "@/components/life/task-item";
import { inputClass } from "@/components/ui/field";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { LIST_LABELS, PROJECT_STATUS_LABELS } from "@/lib/life/constants";
import { taskMeta } from "@/lib/life/format";
import { notePreview } from "@/lib/life/note-preview";
import { searchLife } from "@/lib/life/queries";
import { effectiveList } from "@/lib/rules/gtd/effective-list";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Search · Life" };

/** Search tasks (open and done), projects and notes by their text. */
export default async function SearchPage({
  searchParams,
}: PageProps<"/life/search">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const results = await searchLife(user.id, query);
  const total =
    results.tasks.length + results.projects.length + results.notes.length;

  return (
    <>
      <LifeSubHeader backHref="/life/lists" backLabel="Lists" actions={null} />
      <LifeColumn>
        <ListTitle title="Search" />
        <form role="search" action="/life/search" className="relative">
          <label htmlFor="life-search" className="sr-only">
            Search tasks, projects and notes
          </label>
          <SearchIcon
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="life-search"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Tasks, projects, notes"
            enterKeyHint="search"
            autoFocus={!query}
            className={cn(inputClass, "pl-10")}
          />
        </form>

        {query && total === 0 ? (
          <EmptyState>Nothing matches &ldquo;{query}&rdquo;.</EmptyState>
        ) : null}

        {results.tasks.length > 0 ? (
          <WithTaskSheet userId={user.id}>
            <TaskSection
              id="search-tasks"
              label={`Tasks · ${results.tasks.length}`}
            >
              {results.tasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  meta={[
                    task.completedAt
                      ? "Done"
                      : LIST_LABELS[effectiveList(task, today)],
                    taskMeta(task, today),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
            </TaskSection>
          </WithTaskSheet>
        ) : null}

        {results.projects.length > 0 ? (
          <ResultLinks
            id="search-projects"
            label={`Projects · ${results.projects.length}`}
            items={results.projects.map((project) => ({
              id: project.id,
              href: `/life/projects/${project.id}`,
              title: project.name,
              detail: PROJECT_STATUS_LABELS[project.status],
            }))}
          />
        ) : null}

        {results.notes.length > 0 ? (
          <ResultLinks
            id="search-notes"
            label={`Notes · ${results.notes.length}`}
            items={results.notes.map((note) => ({
              id: note.id,
              href: `/life/notes/${note.id}`,
              title: note.title,
              detail: notePreview(note.body, 90),
            }))}
          />
        ) : null}
      </LifeColumn>
    </>
  );
}

function ResultLinks({
  id,
  label,
  items,
}: {
  id: string;
  label: string;
  items: { id: string; href: string; title: string; detail: string }[];
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <GroupLabel id={id}>{label}</GroupLabel>
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item.id} className="border-b border-border last:border-b-0">
            <Link href={item.href} className="block min-h-14 py-2.5">
              <span className="block text-[15px] font-medium break-words">
                {item.title}
              </span>
              {item.detail ? (
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                  {item.detail}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
