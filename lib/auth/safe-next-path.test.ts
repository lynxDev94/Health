import { describe, expect, it } from "vitest";

import { safeNextPath } from "./safe-next-path";

describe("safeNextPath", () => {
  it.each([
    [null, "/"],
    ["", "/"],
    ["/", "/"],
    ["/habits?week=50", "/habits?week=50"],
    ["https://evil.example", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["javascript:alert(1)", "/"],
    ["/ok\nSet-Cookie:x", "/"],
    ["/login?next=%2Flogin", "/"],
    ["/auth/refused", "/"],
    ["/login-tips", "/login-tips"],
    // Checked after normalising, as the browser will resolve them.
    ["/.//evil.example", "/"],
    ["/./login", "/"],
    ["/x/../auth/refused", "/"],
    ["/%2F/evil.example", "/%2F/evil.example"],
    ["/\u2028x", "/%E2%80%A8x"],
  ])("%s -> %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});
