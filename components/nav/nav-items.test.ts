import { describe, expect, it } from "vitest";

import {
  isActivePath,
  LIFE_FOCUS,
  LIFE_LISTS,
  TODAY,
  TRAIN,
} from "./nav-items";

describe("isActivePath", () => {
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
