import { X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { SearchIcon } from "@/components/icons";
import { SpaceHeader } from "@/components/spaces/space-header";
import type { AppUser } from "@/lib/auth/session";
import { userInitial } from "@/lib/profile/user-initial";

/** "MONEY ▾", search (History) and the avatar, on Money's tab screens. */
export function MoneyHeader({ user }: { user: AppUser }) {
  return (
    <header>
      <SpaceHeader
        space="money"
        initial={userInitial(user.displayName)}
        actions={
          <Link
            href="/money/history#search"
            aria-label="Search"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
          >
            <SearchIcon size={20} />
          </Link>
        }
      />
    </header>
  );
}

/** A full-screen flow's top row (23a–23d): Close, then the title. */
export function FlowHeader({
  title,
  closeHref = "/money",
}: {
  title: string;
  closeHref?: string;
}) {
  return (
    <header className="flex items-center gap-2.5">
      <Link
        href={closeHref}
        aria-label="Close"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
      >
        <X size={20} strokeWidth={2.2} aria-hidden="true" />
      </Link>
      <h1 className="min-w-0 flex-1 font-display text-[30px] leading-none font-extrabold uppercase">
        {title}
      </h1>
    </header>
  );
}

/** The column Money's screens sit in. */
export function MoneyColumn({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3.5 md:max-w-2xl">{children}</div>;
}

/** Small caps label above a group ("CATEGORIES", "WHEN"). */
export function MoneyLabel({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <span
      id={id}
      className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
    >
      {children}
    </span>
  );
}

export function MoneySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="flex flex-col gap-3.5 md:max-w-2xl"
    >
      <div className="flex h-11 items-center justify-between">
        <div className="h-8 w-32 rounded-cell bg-muted" />
        <div className="size-11 rounded-full bg-muted md:hidden" />
      </div>
      <div className="h-4 w-48 rounded-cell bg-muted" />
      <div className="h-14 w-56 rounded-cell bg-muted" />
      <div className="h-2 rounded-full bg-muted" />
      <div className="h-16 rounded-2xl bg-muted" />
      <div className="grid grid-cols-2 gap-2.5">
        <div className="h-28 rounded-[18px] bg-muted" />
        <div className="h-28 rounded-[18px] bg-muted" />
        <div className="h-28 rounded-[18px] bg-muted" />
        <div className="h-28 rounded-[18px] bg-muted" />
      </div>
    </div>
  );
}
