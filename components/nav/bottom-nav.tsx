"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { CameraIcon, PlusIcon } from "@/components/icons";
import { openCaptureSheet } from "@/components/life/capture-sheet";
import { openPlanSheet } from "@/components/plan/plan-sheet-store";
import { useEnabledSpaces } from "@/components/spaces/spaces-context";
import {
  DEFAULT_SPACE_PREFS,
  navSpace,
  type SpaceId,
} from "@/lib/spaces/spaces";
import { cn } from "@/lib/utils";

import {
  CALENDAR,
  COACH,
  isActivePath,
  LIFE_FOCUS,
  LIFE_LISTS,
  LIFE_PROJECTS,
  LIFE_REVIEW,
  MONEY_CHARTS,
  MONEY_GOALS,
  MONEY_HISTORY,
  MONEY_HOME,
  type NavItem,
  PLAN_CALENDAR,
  PLAN_COACH,
  PLAN_DAY,
  PLAN_TODAY,
  TODAY,
  TRAIN,
} from "./nav-items";

export function BottomNav() {
  return <BottomNavView pathname={usePathname()} spaces={useEnabledSpaces()} />;
}

/** Phones only: from md up the sidebar takes over (components/nav/sidebar.tsx). */
export function BottomNavView({
  pathname,
  spaces = DEFAULT_SPACE_PREFS.enabled,
}: {
  pathname: string | null;
  /** the spaces that are on: Settings shows the first one's nav */
  spaces?: readonly SpaceId[];
}) {
  const space = navSpace(pathname, spaces);
  const [left, right]: [NavItem[], NavItem[]] =
    space === "life"
      ? [
          [LIFE_FOCUS, LIFE_LISTS],
          [LIFE_PROJECTS, LIFE_REVIEW],
        ]
      : space === "money"
        ? [
            [MONEY_HOME, MONEY_HISTORY],
            [MONEY_CHARTS, MONEY_GOALS],
          ]
        : space === "plan"
          ? [
              [PLAN_TODAY, PLAN_CALENDAR],
              [PLAN_DAY, PLAN_COACH],
            ]
          : [
              [TODAY, TRAIN],
              [COACH, CALENDAR],
            ];

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid h-20 max-w-md grid-cols-5 items-center">
        {left.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            active={isActivePath(item, pathname)}
          />
        ))}
        <li className="-mt-6.5 flex flex-col items-center gap-0.5">
          {space === "life" ? (
            <button
              type="button"
              onClick={openCaptureSheet}
              className={CENTER_CLASS}
            >
              <CenterIcon>
                <PlusIcon size={26} strokeWidth={2.2} />
              </CenterIcon>
              Capture
            </button>
          ) : space === "plan" ? (
            <button
              type="button"
              onClick={() => openPlanSheet()}
              className={CENTER_CLASS}
            >
              <CenterIcon>
                <PlusIcon size={26} strokeWidth={2.2} />
              </CenterIcon>
              Add
            </button>
          ) : space === "money" ? (
            <Link href="/money/add" className={CENTER_CLASS}>
              <CenterIcon>
                <PlusIcon size={26} strokeWidth={2.2} />
              </CenterIcon>
              Add
            </Link>
          ) : (
            <Link href="/food/new" className={CENTER_CLASS}>
              <CenterIcon>
                <CameraIcon size={26} strokeWidth={2.2} />
              </CenterIcon>
              Add food
            </Link>
          )}
        </li>
        {right.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            active={isActivePath(item, pathname)}
          />
        ))}
      </ul>
    </nav>
  );
}

const CENTER_CLASS =
  "flex flex-col items-center gap-0.5 text-[11px] font-semibold text-primary-text";

function CenterIcon({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-15 items-center justify-center rounded-full border-4 border-background bg-primary text-primary-foreground">
      {children}
    </span>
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
