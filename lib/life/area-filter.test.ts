import { describe, expect, it } from "vitest";

import {
  areaFilterCookie,
  NO_AREA,
  parseAreaFilter,
  validAreaFilter,
} from "./area-filter";

const ID = "3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

describe("parseAreaFilter", () => {
  it("accepts an area id or No area", () => {
    expect(parseAreaFilter(ID)).toBe(ID);
    expect(parseAreaFilter(NO_AREA)).toBe(NO_AREA);
  });

  it("treats anything else as all", () => {
    expect(parseAreaFilter(undefined)).toBeNull();
    expect(parseAreaFilter("")).toBeNull();
    expect(parseAreaFilter("<script>")).toBeNull();
  });
});

describe("validAreaFilter", () => {
  it("keeps an area that still exists", () => {
    expect(validAreaFilter(ID, [ID], false)).toBe(ID);
  });

  it("falls back to all for a deleted area", () => {
    expect(validAreaFilter(ID, ["other"], true)).toBeNull();
  });

  it("keeps No area only while such projects exist", () => {
    expect(validAreaFilter(NO_AREA, [ID], true)).toBe(NO_AREA);
    expect(validAreaFilter(NO_AREA, [ID], false)).toBeNull();
  });
});

describe("areaFilterCookie", () => {
  it("remembers for a year and forgets with null", () => {
    expect(areaFilterCookie(ID)).toContain(`life_projects_area=${ID}`);
    expect(areaFilterCookie(ID)).toContain("Max-Age=31536000");
    expect(areaFilterCookie(null)).toContain("Max-Age=0");
  });
});
