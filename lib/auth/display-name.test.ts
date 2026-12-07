import { describe, expect, it } from "vitest";

import { displayNameFrom } from "./display-name";

describe("displayNameFrom", () => {
  it("prefers full_name, falls back to name", () => {
    expect(displayNameFrom({ full_name: " Ana K ", name: "x" })).toBe("Ana K");
    expect(displayNameFrom({ name: "Ana" })).toBe("Ana");
  });

  it("caps the length at 80", () => {
    expect(displayNameFrom({ full_name: "a".repeat(200) })).toHaveLength(80);
  });

  it("returns null for missing, blank or non-string values", () => {
    expect(displayNameFrom({})).toBeNull();
    expect(displayNameFrom({ full_name: "   " })).toBeNull();
    expect(displayNameFrom({ full_name: 42 })).toBeNull();
  });
});
