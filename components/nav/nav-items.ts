import { ListChecks, Utensils } from "lucide-react";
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
