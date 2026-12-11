import {
  CalendarClock,
  ChartColumn,
  History,
  ListChecks,
  Target,
  Utensils,
} from "lucide-react";
import type { ComponentType } from "react";

import {
  CalendarIcon,
  ChatIcon,
  DumbbellIcon,
  FolderIcon,
  HomeIcon,
  ListIcon,
  ReviewIcon,
  StarIcon,
} from "@/components/icons";

export type NavItem = {
  href: string;
  label: string;
  Icon: ComponentType<{ size?: number }>;
  /** active only on this exact path (a space's start page), not on pages under it */
  exact?: boolean;
  /** other sections that belong to this item (Notes and Tags open from Lists) */
  also?: readonly string[];
};

export const TODAY: NavItem = {
  href: "/",
  label: "Today",
  Icon: HomeIcon,
  exact: true,
};
export const TRAIN: NavItem = {
  href: "/train",
  label: "Train",
  Icon: DumbbellIcon,
};
export const CALENDAR: NavItem = {
  href: "/calendar",
  label: "Calendar",
  Icon: CalendarIcon,
};
export const COACH: NavItem = {
  href: "/coach",
  label: "Coach",
  Icon: ChatIcon,
};
export const FOOD_LOG: NavItem = {
  href: "/food",
  label: "Food log",
  Icon: Utensils,
};
export const HABITS: NavItem = {
  href: "/habits",
  label: "Habits",
  Icon: ListChecks,
};

export const LIFE_FOCUS: NavItem = {
  href: "/life",
  label: "Focus",
  Icon: StarIcon,
  exact: true,
};
export const LIFE_LISTS: NavItem = {
  href: "/life/lists",
  label: "Lists",
  Icon: ListIcon,
  also: ["/life/notes", "/life/tags", "/life/search"],
};
export const LIFE_PROJECTS: NavItem = {
  href: "/life/projects",
  label: "Projects",
  Icon: FolderIcon,
};
export const LIFE_REVIEW: NavItem = {
  href: "/life/review",
  label: "Review",
  Icon: ReviewIcon,
};

export const MONEY_HOME: NavItem = {
  href: "/money",
  label: "Home",
  Icon: HomeIcon,
  exact: true,
};
export const MONEY_HISTORY: NavItem = {
  href: "/money/history",
  label: "History",
  Icon: History,
  also: ["/money/transactions"],
};
export const MONEY_CHARTS: NavItem = {
  href: "/money/charts",
  label: "Charts",
  Icon: ChartColumn,
};
export const MONEY_GOALS: NavItem = {
  href: "/money/goals",
  label: "Goals",
  Icon: Target,
};

export const PLAN_TODAY: NavItem = {
  href: "/plan",
  label: "Today",
  Icon: HomeIcon,
  exact: true,
};
export const PLAN_CALENDAR: NavItem = {
  href: "/plan/calendar",
  label: "Calendar",
  Icon: CalendarIcon,
};
export const PLAN_DAY: NavItem = {
  href: "/plan/day",
  label: "Day",
  Icon: CalendarClock,
};
export const PLAN_COACH: NavItem = {
  href: "/plan/coach",
  label: "Coach",
  Icon: ChatIcon,
};

/** Sidebar sections (md up), one per space. */
export const HEALTH_SIDEBAR: NavItem[] = [
  TODAY,
  TRAIN,
  CALENDAR,
  FOOD_LOG,
  HABITS,
  COACH,
];
export const LIFE_SIDEBAR: NavItem[] = [
  LIFE_FOCUS,
  LIFE_LISTS,
  LIFE_PROJECTS,
  LIFE_REVIEW,
];
export const MONEY_SIDEBAR: NavItem[] = [
  MONEY_HOME,
  MONEY_HISTORY,
  MONEY_CHARTS,
  MONEY_GOALS,
];
export const PLAN_SIDEBAR: NavItem[] = [
  PLAN_TODAY,
  PLAN_CALENDAR,
  PLAN_DAY,
  PLAN_COACH,
];

/** `pathname` is null while it streams in (dynamic routes), so nothing is active yet. */
export function isActivePath(
  item: Pick<NavItem, "href" | "exact" | "also">,
  pathname: string | null,
): boolean {
  if (pathname === null) return false;
  if (item.exact || item.href === "/") return pathname === item.href;
  return [item.href, ...(item.also ?? [])].some(
    (href) => pathname === href || pathname.startsWith(`${href}/`),
  );
}
