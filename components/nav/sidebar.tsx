"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CameraIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

import {
  CALENDAR,
  COACH,
  FOOD_LOG,
  HABITS,
  isActivePath,
  type NavItem,
  TODAY,
  TRAIN,
} from "./nav-items";

const ITEMS: NavItem[] = [TODAY, TRAIN, CALENDAR, FOOD_LOG, HABITS, COACH];

type SidebarProps = {
  /** first letter of the name; null while the session loads */
  initial: string | null;
  name: string | null;
};

export function Sidebar(props: SidebarProps) {
  return <SidebarView {...props} pathname={usePathname()} />;
}

/**
 * Tablet and desktop navigation (md up; phones use the bottom nav): icons only at md,
 * icons and labels from lg.
 */
export function SidebarView({
  initial,
  name,
  pathname,
}: SidebarProps & { pathname: string | null }) {
  const settingsActive =
    isActivePath("/settings", pathname) || isActivePath("/body", pathname);

  return (
    <nav
      aria-label="Main"
      className="fixed inset-y-0 left-0 z-10 hidden w-[calc(5rem+env(safe-area-inset-left))] flex-col gap-6 border-r border-border bg-surface pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] md:flex lg:w-[calc(15rem+env(safe-area-inset-left))]"
    >
      <div className="flex justify-center px-3 lg:px-4">
        <Link
          href="/food/new"
          title="Add food"
          className="flex size-13 items-center justify-center gap-2 rounded-button bg-primary font-semibold text-primary-foreground transition-opacity hover:opacity-90 lg:h-13 lg:w-full"
        >
          <CameraIcon size={22} strokeWidth={2.2} />
          <span className="sr-only lg:not-sr-only">Add food</span>
        </Link>
      </div>

      <ul className="flex flex-1 flex-col gap-1 px-3 lg:px-4">
        {ITEMS.map((item) => (
          <SidebarLink
            key={item.href}
            item={item}
            active={isActivePath(item.href, pathname)}
          />
        ))}
      </ul>

      <div className="px-3 lg:px-4">
        <Link
          href="/settings"
          title="Profile and settings"
          aria-current={settingsActive ? "page" : undefined}
          className={cn(
            "flex min-h-13 items-center justify-center gap-3 rounded-xl p-1 transition-colors hover:bg-muted lg:justify-start lg:px-2",
            settingsActive && "bg-muted",
          )}
        >
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-inverse text-base font-extrabold text-inverse-foreground"
          >
            {initial}
          </span>
          <span className="sr-only lg:not-sr-only lg:min-w-0 lg:flex-1">
            <span className="block truncate text-sm font-semibold">
              {name ?? "Profile"}
            </span>
            <span className="block text-xs text-muted-foreground">
              Settings
            </span>
          </span>
        </Link>
      </div>
    </nav>
  );
}

function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  const { href, label, Icon } = item;
  return (
    <li>
      <Link
        href={href}
        title={label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-12 items-center justify-center gap-3 rounded-xl px-3 text-sm transition-colors hover:bg-muted lg:justify-start",
          active
            ? "bg-muted font-semibold text-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Icon size={22} />
        <span className="sr-only lg:not-sr-only">{label}</span>
      </Link>
    </li>
  );
}
