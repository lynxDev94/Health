"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CameraIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

import {
  CALENDAR,
  COACH,
  isActivePath,
  type NavItem,
  TODAY,
  TRAIN,
} from "./nav-items";

const LEFT_ITEMS: NavItem[] = [TODAY, TRAIN];
const RIGHT_ITEMS: NavItem[] = [COACH, CALENDAR];

export function BottomNav() {
  return <BottomNavView pathname={usePathname()} />;
}

/** Phones only: from md up the sidebar takes over (components/nav/sidebar.tsx). */
export function BottomNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid h-20 max-w-md grid-cols-5 items-center">
        {LEFT_ITEMS.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            active={isActivePath(item.href, pathname)}
          />
        ))}
        <li className="-mt-6.5 flex flex-col items-center gap-0.5">
          <Link
            href="/food/new"
            className="flex flex-col items-center gap-0.5 text-[11px] font-semibold text-primary-text"
          >
            <span className="flex size-15 items-center justify-center rounded-full border-4 border-background bg-primary text-primary-foreground">
              <CameraIcon size={26} strokeWidth={2.2} />
            </span>
            Add food
          </Link>
        </li>
        {RIGHT_ITEMS.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            active={isActivePath(item.href, pathname)}
          />
        ))}
      </ul>
    </nav>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const { href, label, Icon } = item;
  return (
    <li className="flex justify-center">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-11 min-w-11 flex-col items-center justify-center gap-1 text-[11px]",
          active ? "font-semibold text-foreground" : "text-muted-foreground",
        )}
      >
        <Icon size={22} />
        {label}
      </Link>
    </li>
  );
}
