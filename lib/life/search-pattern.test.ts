import { describe, expect, it } from "vitest";

import { likePattern } from "./search-pattern";

describe("likePattern", () => {
  it("wraps plain text in wildcards and quotes", () => {
    expect(likePattern("  car ad ")).toBe('"*car ad*"');
  });

  it("is null for nothing to search", () => {
    expect(likePattern("   ")).toBeNull();
    expect(likePattern("**")).toBeNull();
  });

  it("makes LIKE wildcards literal and escapes for PostgREST", () => {
    // 100% → LIKE 100\% → quoted 100\\% (PostgREST unquotes it back to 100\%)
    expect(likePattern("100%")).toBe('"*100\\\\%*"');
    // a_b\c → LIKE a\_b\\c → quoted a\\_b\\\\c
    expect(likePattern("a_b\\c")).toBe('"*a\\\\_b\\\\\\\\c*"');
    expect(likePattern('a"b')).toBe('"*a\\"b*"');
  });

  it("keeps filter syntax inside the quotes", () => {
    expect(likePattern("a,b.eq.1)")).toBe('"*a,b.eq.1)*"');
  });
});
