import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getLifeProjects, getLifeTags } from "@/lib/life/queries";

import { SearchLink } from "./search-link";
import { TaskSheetProvider } from "./task-sheet";

export { SearchLink };

/** Header of a screen inside Life: "‹ Lists" back, and search (or other buttons). */
export function LifeSubHeader({
  backHref,
  backLabel,
  actions = <SearchLink />,
}: {
  backHref: string;
  backLabel: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex items-center justify-between gap-2">
      <Link
        href={backHref}
        className="-ml-1 flex h-11 min-w-0 items-center gap-1 pr-3 text-[15px] font-semibold"
      >
        <ChevronLeft size={22} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{backLabel}</span>
      </Link>
      <div className="flex items-center gap-2">{actions}</div>
    </header>
  );
}

/** "NEXT 23": the screen title with its count in the accent colour. */
export function ListTitle({
  title,
  count,
  subtitle,
}: {
  title: string;
  count?: number;
  subtitle?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="font-display text-[44px] leading-[0.9] font-extrabold break-words uppercase">
        {title}
        {count !== undefined ? (
          <span className="text-primary-text"> {count}</span>
        ) : null}
      </h1>
      {subtitle ? (
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      ) : null}
    </div>
  );
}

/** Section label inside a list ("CAR SALE", "FOLLOW UP TODAY"). */
export function GroupLabel({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <h2
      id={id}
      className="mt-2 text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase"
    >
      {children}
    </h2>
  );
}

/** Starts the sheet's queries early, alongside the page's own (both are request-cached). */
export function preloadTaskSheet(userId: string): void {
  void getLifeProjects(userId);
  void getLifeTags(userId);
}

/** Loads the pickers' projects and tags and lets every row below open the task sheet. */
export async function WithTaskSheet({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const [projects, tags, user] = await Promise.all([
    getLifeProjects(userId),
    getLifeTags(userId),
    requireAppUser(),
  ]);
  return (
    <TaskSheetProvider
      today={userToday(user)}
      projects={projects.map(({ id, name, status }) => ({ id, name, status }))}
      tags={tags}
    >
      {children}
    </TaskSheetProvider>
  );
}

/** A labelled group of task rows ("CAR SALE" and its tasks). */
export function TaskSection({
  id,
  label,
  children,
}: {
  id: string;
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <GroupLabel id={id}>{label}</GroupLabel>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

/** The column every Life list screen sits in. */
export function LifeColumn({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4 md:max-w-2xl">{children}</div>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[20px] bg-surface p-4 text-sm text-muted-foreground">
      {children}
    </p>
  );
}
