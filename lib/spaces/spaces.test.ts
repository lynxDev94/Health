import { describe, expect, it } from "vitest";

import { lastSpaceRedirect, parseSpaceId, spaceOfPath } from "./spaces";

describe("spaceOfPath", () => {
  it("puts /life and everything under it in Life", () => {
    expect(spaceOfPath("/life")).toBe("life");
    expect(spaceOfPath("/life/lists/next")).toBe("life");
  });

  it("puts /money and everything under it in Money", () => {
    expect(spaceOfPath("/money")).toBe("money");
    expect(spaceOfPath("/money/history")).toBe("money");
    expect(spaceOfPath("/moneyball")).toBe("health");
  });

  it("keeps every other page in Health, but not a lookalike path", () => {
    expect(spaceOfPath("/")).toBe("health");
    expect(spaceOfPath("/habits/abc")).toBe("health");
    expect(spaceOfPath("/lifestyle")).toBe("health");
  });

  it("leaves Settings out of both", () => {
    expect(spaceOfPath("/settings")).toBeNull();
    expect(spaceOfPath("/settings/anything")).toBeNull();
  });
});

describe("parseSpaceId", () => {
  it("accepts only known spaces", () => {
    expect(parseSpaceId("life")).toBe("life");
    expect(parseSpaceId("budget")).toBeNull();
    expect(parseSpaceId(undefined)).toBeNull();
  });
});

describe("lastSpaceRedirect", () => {
  const open = { pathname: "/", fetchMode: "navigate", lastSpace: "life" };

  it("reopens Life when the app is loaded at its start page", () => {
    expect(lastSpaceRedirect(open)).toBe("/life");
    expect(lastSpaceRedirect({ ...open, lastSpace: "money" })).toBe("/money");
  });

  it("stays when the last space was Health, unknown or missing", () => {
    expect(lastSpaceRedirect({ ...open, lastSpace: "health" })).toBeNull();
    expect(lastSpaceRedirect({ ...open, lastSpace: "budget" })).toBeNull();
    expect(lastSpaceRedirect({ ...open, lastSpace: undefined })).toBeNull();
  });

  it("never redirects in-app navigations or prefetches", () => {
    expect(lastSpaceRedirect({ ...open, fetchMode: "cors" })).toBeNull();
    expect(lastSpaceRedirect({ ...open, fetchMode: null })).toBeNull();
  });

  it("only applies to the start page", () => {
    expect(lastSpaceRedirect({ ...open, pathname: "/habits" })).toBeNull();
  });
});
