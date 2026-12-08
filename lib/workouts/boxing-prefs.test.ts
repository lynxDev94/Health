import { describe, expect, it } from "vitest";

import { DEFAULT_BOXING_PREFS, parseBoxingPrefs } from "./boxing-prefs";

describe("parseBoxingPrefs", () => {
  it("reads a stored level and pace", () => {
    expect(parseBoxingPrefs('{"level":"advanced","pace":4}')).toEqual({
      level: "advanced",
      pace: 4,
    });
  });

  it("falls back for missing, broken or unknown values", () => {
    expect(parseBoxingPrefs(null)).toEqual(DEFAULT_BOXING_PREFS);
    expect(parseBoxingPrefs("{oops")).toEqual(DEFAULT_BOXING_PREFS);
    expect(parseBoxingPrefs('{"level":"pro","pace":7}')).toEqual(
      DEFAULT_BOXING_PREFS,
    );
  });
});
