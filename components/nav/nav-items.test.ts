import { describe, expect, it } from "vitest";

import {
  isActivePath,
  LIFE_FOCUS,
  LIFE_LISTS,
  PLAN_CALENDAR,
  PLAN_DAY,
  PLAN_TODAY,
  TODAY,
  TRAIN,
} from "./nav-items";

describe("isActivePath", () => {
  it("Plan: Today only on /plan, Day on every day, Calendar on its months", () => {
    expect(isActivePath(PLAN_TODAY, "/plan")).toBe(true);
    expect(isActivePath(PLAN_TODAY, "/plan/day")).toBe(false);
    expect(isActivePath(PLAN_DAY, "/plan/day/2026-12-15")).toBe(true);
    expect(isActivePath(PLAN_CALENDAR, "/plan/calendar")).toBe(true);
    expect(isActivePath(PLAN_DAY, "/plan/calendar")).toBe(false);
  });

  it("keeps a space's start page active only on itself", () => {
    expect(isActivePath(TODAY, "/")).toBe(true);
    expect(isActivePath(TODAY, "/train")).toBe(false);
    expect(isActivePath(LIFE_FOCUS, "/life")).toBe(true);
    expect(isActivePath(LIFE_FOCUS, "/life/lists")).toBe(false);
  });

  it("keeps other items active on the pages under them", () => {
    expect(isActivePath(TRAIN, "/train/routines")).toBe(true);
    expect(isActivePath(LIFE_LISTS, "/life/lists/next")).toBe(true);
    expect(isActivePath({ href: "/settings" }, "/settings")).toBe(true);
    expect(isActivePath(TRAIN, "/trainer")).toBe(false);
  });

  it("counts the sections an item opens as its own", () => {
    expect(isActivePath(LIFE_LISTS, "/life/notes/abc")).toBe(true);
    expect(isActivePath(LIFE_LISTS, "/life/search")).toBe(true);
    expect(isActivePath(LIFE_LISTS, "/life/notesx")).toBe(false);
  });

  it("marks nothing while the path streams in", () => {
    expect(isActivePath(TODAY, null)).toBe(false);
  });
});
