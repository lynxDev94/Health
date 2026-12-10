import { describe, expect, it } from "vitest";

import {
  checklistProgress,
  checklistProgressLabel,
  moveItem,
} from "./checklist";

describe("checklistProgress", () => {
  it("is null without items", () => {
    expect(checklistProgress([])).toBeNull();
    expect(checklistProgressLabel([])).toBeNull();
  });

  it("counts done items", () => {
    const items = [{ done: true }, { done: false }, { done: true }];
    expect(checklistProgress(items)).toBe("2/3");
    expect(checklistProgressLabel(items)).toBe("Checklist 2 of 3");
  });
});

describe("moveItem", () => {
  it("moves an item up or down one place", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
  });

  it("leaves the order alone at the ends or out of range", () => {
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 5, -1)).toEqual(["a", "b"]);
  });

  it("returns a new array", () => {
    const items = ["a", "b"];
    expect(moveItem(items, 0, 1)).not.toBe(items);
  });
});
