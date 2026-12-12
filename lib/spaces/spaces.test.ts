import { describe, expect, it } from "vitest";

import {
  decodeSpacePrefs,
  DEFAULT_SPACE_PREFS,
  encodeSpacePrefs,
  homeSpace,
  navSpace,
  normalizeSpacePrefs,
  offSpaceRedirect,
  parseSpaceId,
  type SpacePrefs,
  spaceOfPath,
  startPageRedirect,
  toggleSpace,
} from "./spaces";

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

describe("Plan's paths", () => {
  it("puts /plan and everything under it in Plan", () => {
    expect(spaceOfPath("/plan")).toBe("plan");
    expect(spaceOfPath("/plan/day/2026-12-12")).toBe("plan");
    expect(spaceOfPath("/planning")).toBe("health");
  });
});

const prefs = (enabled: SpacePrefs["enabled"], start: SpacePrefs["start"]) => ({
  enabled,
  start,
});

describe("normalizeSpacePrefs", () => {
  it("keeps known spaces in menu order and a start space that is on", () => {
    expect(
      normalizeSpacePrefs({
        enabled: ["plan", "health", "budget"],
        start: "plan",
      }),
    ).toEqual(prefs(["health", "plan"], "plan"));
  });

  it("falls back to Health and 'last' when nothing usable is stored", () => {
    expect(normalizeSpacePrefs({ enabled: [], start: "money" })).toEqual(
      prefs(["health"], "last"),
    );
    expect(normalizeSpacePrefs({ enabled: null, start: null })).toEqual(
      DEFAULT_SPACE_PREFS,
    );
  });
});

describe("homeSpace", () => {
  it("a start space wins over the last space used", () => {
    expect(homeSpace(prefs(["health", "plan"], "plan"), "health")).toBe("plan");
  });

  it("'last': the last space used while it's on, else the first that is on", () => {
    const p = prefs(["life", "plan"], "last");
    expect(homeSpace(p, "plan")).toBe("plan");
    expect(homeSpace(p, "money")).toBe("life");
    expect(homeSpace(p, undefined)).toBe("life");
  });
});

describe("toggleSpace", () => {
  it("turns a space on or off, keeping menu order", () => {
    expect(toggleSpace(DEFAULT_SPACE_PREFS, "plan", true)).toEqual(
      prefs(["health", "life", "money", "plan"], "last"),
    );
    expect(toggleSpace(DEFAULT_SPACE_PREFS, "life", false)).toEqual(
      prefs(["health", "money"], "last"),
    );
  });

  it("turning off the start space makes the app open where it was left off", () => {
    expect(
      toggleSpace(prefs(["health", "plan"], "plan"), "plan", false),
    ).toEqual(prefs(["health"], "last"));
  });

  it("refuses to turn off the last space that is on", () => {
    expect(toggleSpace(prefs(["plan"], "plan"), "plan", false)).toBeNull();
  });
});

describe("the prefs cookie", () => {
  it("round-trips and refuses junk", () => {
    const p = prefs(["health", "plan"], "plan");
    expect(encodeSpacePrefs(p)).toBe("plan.health-plan");
    expect(decodeSpacePrefs(encodeSpacePrefs(p))).toEqual(p);
    expect(decodeSpacePrefs(undefined)).toBeNull();
    expect(decodeSpacePrefs("junk")).toBeNull();
  });
});

describe("startPageRedirect", () => {
  const open = {
    pathname: "/",
    fetchMode: "navigate",
    lastSpace: "life",
    prefs: undefined,
  };

  it("without prefs: reopens the last space, as before", () => {
    expect(startPageRedirect(open)).toBe("/life");
    expect(startPageRedirect({ ...open, lastSpace: "money" })).toBe("/money");
    expect(startPageRedirect({ ...open, lastSpace: "health" })).toBeNull();
    expect(startPageRedirect({ ...open, lastSpace: "budget" })).toBeNull();
    expect(startPageRedirect({ ...open, lastSpace: undefined })).toBeNull();
  });

  it("a start space wins; a last space that is off doesn't count", () => {
    expect(startPageRedirect({ ...open, prefs: "plan.health-plan" })).toBe(
      "/plan",
    );
    expect(startPageRedirect({ ...open, prefs: "last.plan" })).toBe("/plan");
    expect(
      startPageRedirect({ ...open, prefs: "health.health-life" }),
    ).toBeNull();
  });

  it("never redirects in-app navigations or prefetches", () => {
    expect(startPageRedirect({ ...open, fetchMode: "cors" })).toBeNull();
    expect(startPageRedirect({ ...open, fetchMode: null })).toBeNull();
  });

  it("only applies to the start page", () => {
    expect(startPageRedirect({ ...open, pathname: "/habits" })).toBeNull();
  });
});

describe("offSpaceRedirect", () => {
  const p = prefs(["health", "life", "money"], "last");

  it("sends a page of a space that is off to the home space", () => {
    expect(offSpaceRedirect("/plan/day/2026-12-12", p, "life")).toBe("/life");
    expect(offSpaceRedirect("/plan", p, "plan")).toBe("/");
    expect(offSpaceRedirect("/", prefs(["plan"], "plan"), "health")).toBe(
      "/plan",
    );
  });

  it("leaves pages of spaces that are on, and Settings, alone", () => {
    expect(offSpaceRedirect("/money", p, "life")).toBeNull();
    expect(
      offSpaceRedirect("/settings", prefs(["plan"], "plan"), null),
    ).toBeNull();
  });
});

describe("navSpace", () => {
  it("a space's own pages show its nav", () => {
    expect(navSpace("/plan/day", ["health", "plan"])).toBe("plan");
  });

  it("Settings and a streaming path: Health if on, else the first space on", () => {
    expect(navSpace("/settings", ["health", "plan"])).toBe("health");
    expect(navSpace("/settings", ["life", "plan"])).toBe("life");
    expect(navSpace(null, ["plan"])).toBe("plan");
  });
});
