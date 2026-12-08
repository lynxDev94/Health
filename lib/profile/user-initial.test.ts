import { describe, expect, it } from "vitest";

import { userInitial } from "./user-initial";

describe("userInitial", () => {
  it("uses the first letter of the name", () => {
    expect(userInitial("  rasa ")).toBe("R");
  });

  it.each([null, undefined, "", "   "])("falls back to ME for %j", (name) => {
    expect(userInitial(name)).toBe("ME");
  });
});
