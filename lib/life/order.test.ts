import { describe, expect, it } from "vitest";

import {
  appendPosition,
  moveBy,
  projectsInScope,
  reconcileOrder,
} from "./order";

describe("projectsInScope", () => {
  const projects = [
    { id: "a", status: "active", areaId: "biz" },
    { id: "b", status: "active", areaId: null },
    { id: "c", status: "someday", areaId: "biz" },
    { id: "d", status: "active", areaId: "biz" },
    { id: "e", status: "active", areaId: "home" },
  ];

  it("keeps one status, every area, in order", () => {
    expect(projectsInScope(projects, { status: "active", area: null })).toEqual(
      ["a", "b", "d", "e"],
    );
  });

  it("narrows to one area with the filter on", () => {
    expect(
      projectsInScope(projects, { status: "active", area: "biz" }),
    ).toEqual(["a", "d"]);
  });

  it("narrows to projects without an area", () => {
    expect(
      projectsInScope(projects, { status: "active", area: "none" }),
    ).toEqual(["b"]);
  });

  it("reorders only among the visible projects", () => {
    const visible = projectsInScope(projects, {
      status: "active",
      area: "biz",
    });
    expect(moveBy(visible, "d", -1)).toEqual(["d", "a"]);
  });
});

describe("reconcileOrder", () => {
  it("keeps a local order of the same rows", () => {
    expect(reconcileOrder(["c", "a", "b"], ["a", "b", "c"])).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  it("drops rows that left and adds new ones at the end", () => {
    expect(reconcileOrder(["c", "x", "a"], ["a", "c", "n"])).toEqual([
      "c",
      "a",
      "n",
    ]);
  });

  it("shows the server's rows when the local order is another list's", () => {
    expect(reconcileOrder(["x", "y"], ["a", "b"])).toEqual(["a", "b"]);
  });
});

describe("appendPosition", () => {
  it("puts a new row last", () => {
    expect(appendPosition([10, 40, 20])).toBe(50);
    expect(appendPosition([])).toBe(10);
  });
});

describe("moveBy", () => {
  it("moves one place, and not past either end", () => {
    expect(moveBy(["a", "b", "c"], "c", -1)).toEqual(["a", "c", "b"]);
    expect(moveBy(["a", "b", "c"], "a", 1)).toEqual(["b", "a", "c"]);
    expect(moveBy(["a", "b"], "a", -1)).toBeNull();
    expect(moveBy(["a", "b"], "b", 1)).toBeNull();
    expect(moveBy(["a"], "x", 1)).toBeNull();
  });
});
