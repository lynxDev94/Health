import {
  CalendarClock,
  CircleArrowRight,
  CloudSun,
  Hourglass,
  Inbox,
  type LucideIcon,
  StickyNote,
  Tag,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { LifeHeader, LifeTitle } from "@/components/life/life-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { tagLabel } from "@/lib/life/format";
import { countLifeNotes, getOpenLifeTasks } from "@/lib/life/queries";
import { effectiveList } from "@/lib/rules/gtd/effective-list";
import { listCounts } from "@/lib/rules/gtd/lists";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Lists · Life" };

/** The lists hub (17a): a tile per list with its count, then Next by tag. */
export default async function ListsPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  const [tasks, noteCount] = await Promise.all([
    getOpenLifeTasks(user.id),
    countLifeNotes(user.id),
  ]);
  const counts = listCounts(tasks, today);
  const byTag = nextByTag(
    tasks.filter((task) => effectiveList(task, today) === "next"),
  );

  return (
    <>
      <LifeHeader user={user} />
      <LifeTitle title="Lists" />
      <div className="flex flex-col gap-6 md:max-w-2xl">
        <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
          <Tile
            href="/life/lists/inbox"
            Icon={Inbox}
            label="Inbox"
            hint="process"
            count={counts.inbox}
            primary
          />
          <Tile
            href="/life/lists/next"
            Icon={CircleArrowRight}
            label="Next"
            count={counts.next}
          />
          <Tile
            href="/life/lists/waiting"
            Icon={Hourglass}
            label="Waiting"
            count={counts.waiting}
          />
          <Tile
            href="/life/lists/scheduled"
            Icon={CalendarClock}
            label="Scheduled"
            count={counts.scheduled}
          />
          <Tile
            href="/life/lists/someday"
            Icon={CloudSun}
            label="Someday"
            count={counts.someday}
          />
          <Tile
            href="/life/notes"
            Icon={StickyNote}
            label="Notes"
            count={noteCount}
          />
        </ul>

        <section aria-labelledby="by-tag" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2
              id="by-tag"
              className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
            >
              By tag
            </h2>
            <Link
              href="/life/tags"
              className="flex min-h-11 items-center text-[13px] font-semibold text-primary-text"
            >
              Edit tags
            </Link>
          </div>
          {byTag.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {byTag.map(({ name, count }) => (
                <li key={name}>
                  <Link
                    href={`/life/lists/next?tags=${encodeURIComponent(name)}`}
                    className="flex h-11 items-center gap-1.5 rounded-full border border-track px-3.5 text-[13px] font-semibold text-foreground-soft"
                  >
                    <Tag size={14} aria-hidden="true" />
                    {tagLabel(name)}
                    <span className="text-muted-foreground">{count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Tag tasks by where or how you do them (@phone, @computer) to find
              the right one for the moment.
            </p>
          )}
        </section>
      </div>
    </>
  );
}

function nextByTag(tasks: { tags: string[] }[]) {
  const counts = new Map<string, number>();
  for (const task of tasks)
    for (const tag of task.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function Tile({
  href,
  Icon,
  label,
  hint,
  count,
  primary = false,
}: {
  href: string;
  Icon: LucideIcon;
  label: string;
  hint?: string;
  count: number;
  primary?: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        className={cn(
          "flex h-21 flex-col justify-between rounded-[18px] px-3.5 py-3",
          primary
            ? "bg-primary text-primary-foreground"
            : "bg-surface text-foreground",
        )}
      >
        <span
          className={cn(
            "flex items-center justify-between",
            !primary && "text-muted-foreground",
          )}
        >
          <Icon size={20} aria-hidden="true" />
          <span
            className={cn(
              "font-display text-[28px] leading-none font-extrabold",
              !primary && "text-foreground",
            )}
          >
            {count}
          </span>
        </span>
        <span className="text-[15px] font-bold">
          {label}
          {hint ? <span className="font-medium"> · {hint}</span> : null}
        </span>
      </Link>
    </li>
  );
}
