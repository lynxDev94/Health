import { ListChecks, Utensils } from "lucide-react";
import type { ComponentType } from "react";

import {
  CalendarIcon,
  ChatIcon,
  DumbbellIcon,
  HomeIcon,
} from "@/components/icons";

export type NavItem = {
  href: string;
  label: string;
  Icon: ComponentType<{ size?: number }>;
};

export const TODAY: NavItem = { href: "/", label: "Today", Icon: HomeIcon };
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

/** `pathname` is null while it streams in (dynamic routes), so nothing is active yet. */
export function isActivePath(href: string, pathname: string | null): boolean {
  if (pathname === null) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
