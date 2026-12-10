import { describe, expect, it } from "vitest";

import { nextHref, parseNextQuery } from "./next-href";

describe("nextHref", () => {
  it("leaves the defaults out", () => {
    expect(nextHref({ group: "project", tags: [], done: false })).toBe(
      "/life/lists/next",
    );
  });

  it("keeps grouping, tags and Show completed", () => {
    expect(
      nextHref({ group: "tag", tags: ["phone", "home"], done: true }),
    ).toBe("/life/lists/next?group=tag&tags=phone%2Chome&done=1");
  });
});

describe("parseNextQuery", () => {
  it("round-trips nextHref", () => {
    const query = {
      group: "tag",
      tags: ["phone", "home"],
      done: true,
    } as const;
    const params = Object.fromEntries(
      new URL(nextHref(query), "https://x").searchParams,
    );
    expect(parseNextQuery(params)).toEqual(query);
  });

  it("falls back on unknown or repeated values", () => {
    expect(
      parseNextQuery({ group: "x", tags: ["a", "b"], done: "yes" }),
    ).toEqual({ group: "project", tags: [], done: false });
  });

  it("drops empty and duplicate tags", () => {
    expect(parseNextQuery({ tags: "Phone,,phone, home" }).tags).toEqual([
      "phone",
      "home",
    ]);
  });
});
