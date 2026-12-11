"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CameraIcon, PlusIcon } from "@/components/icons";
import { openCaptureSheet } from "@/components/life/capture-sheet";
import { openPlanSheet } from "@/components/plan/plan-sheet";
import { useEnabledSpaces } from "@/components/spaces/spaces-context";
import { type SpaceId, spaceOfPath } from "@/lib/spaces/spaces";
import { cn } from "@/lib/utils";

import {
  HEALTH_SIDEBAR,
  isActivePath,
  LIFE_SIDEBAR,
  MONEY_SIDEBAR,
  type NavItem,
  PLAN_SIDEBAR,
} from "./nav-items";

const SECTIONS: { space: SpaceId; label: string; items: NavItem[] }[] = [
  { space: "health", label: "Health", items: HEALTH_SIDEBAR },
  { space: "life", label: "Life", items: LIFE_SIDEBAR },
  { space: "money", label: "Money", items: MONEY_SIDEBAR },
  { space: "plan", label: "Plan", items: PLAN_SIDEBAR },
];

const PRIMARY_CLASS =
  "flex size-13 items-center justify-center gap-2 rounded-button bg-primary font-semibold text-primary-foreground transition-opacity hover:opacity-90 lg:h-13 lg:w-full";

type SidebarProps = {
  /** first letter of the name; null while the session loads */
  initial: string | null;
  name: string | null;
};

export function Sidebar(props: SidebarProps) {
  return (
    <SidebarView
      {...props}
      pathname={usePathname()}
      spaces={useEnabledSpaces()}
    />
  );
}

/**
 * Tablet and desktop navigation (md up; phones use the bottom nav): icons only at md,
 * icons and labels from lg.
 */
export function SidebarView({
  initial,
  name,
  pathname,
  spaces,
}: SidebarProps & {
  pathname: string | null;
  /** the spaces that are on; their sections only */
  spaces: readonly SpaceId[];
}) {
  const settingsActive =
    isActivePath({ href: "/settings" }, pathname) ||
    isActivePath({ href: "/body" }, pathname);
  const space = pathname === null ? null : spaceOfPath(pathname);

  return (
    <nav
      aria-label="Main"
      className="fixed inset-y-0 left-0 z-10 hidden w-[calc(5rem+env(safe-area-inset-left))] flex-col gap-6 border-r border-border bg-surface pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] md:flex lg:w-[calc(15rem+env(safe-area-inset-left))]"
    >
      <div className="flex justify-center px-3 lg:px-4">
        {/* The primary action follows the space on screen. */}
        {space === "life" ? (
          <button
            type="button"
            onClick={openCaptureSheet}
            title="Capture"
            className={PRIMARY_CLASS}
          >
            <PlusIcon size={22} strokeWidth={2.2} />
            <span className="sr-only lg:not-sr-only">Capture</span>
          </button>
        ) : space === "plan" ? (
          <button
            type="button"
            onClick={() => openPlanSheet()}
            title="Add"
            className={PRIMARY_CLASS}
          >
            <PlusIcon size={22} strokeWidth={2.2} />
            <span className="sr-only lg:not-sr-only">Add</span>
          </button>
        ) : space === "money" ? (
          <Link href="/money/add" title="Add expense" className={PRIMARY_CLASS}>
            <PlusIcon size={22} strokeWidth={2.2} />
            <span className="sr-only lg:not-sr-only">Add expense</span>
          </Link>
        ) : (
          <Link href="/food/new" title="Add food" className={PRIMARY_CLASS}>
            <CameraIcon size={22} strokeWidth={2.2} />
            <span className="sr-only lg:not-sr-only">Add food</span>
          </Link>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 lg:px-4">
        {SECTIONS.filter((section) => spaces.includes(section.space)).map(
          (section) => (
            <section
              key={section.label}
              aria-label={section.label}
              className="flex flex-col gap-1 border-t border-border pt-3 first:border-t-0 first:pt-0"
            >
              <h2 className="sr-only px-3 text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase lg:not-sr-only lg:pb-1">
                {section.label}
              </h2>
              <ul className="flex flex-col gap-1">
                {section.items.map((item) => (
                  <SidebarLink
                    key={item.href}
                    item={item}
                    active={isActivePath(item, pathname)}
                  />
                ))}
              </ul>
            </section>
          ),
        )}
      </div>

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
