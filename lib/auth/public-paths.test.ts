import { describe, expect, it } from "vitest";

import { isPublicPath } from "./public-paths";

describe("isPublicPath", () => {
  it.each([
    ["/login", true],
    ["/no-access", true],
    ["/auth/callback", true],
    ["/", false],
    ["/loginx", false],
    ["/auth/signout", false],
    ["/train", false],
  ])("%s -> %s", (path, expected) => {
    expect(isPublicPath(path)).toBe(expected);
  });
});
