import { describe, expect, it } from "vitest";

import { notePreview } from "./note-preview";

describe("notePreview", () => {
  it("drops Markdown marks and joins lines", () => {
    expect(
      notePreview("# Car\n- **VW** Passat\n- [ad](https://x.lt) on `site`"),
    ).toBe("Car VW Passat ad on site");
  });

  it("shortens long notes", () => {
    expect(notePreview("word ".repeat(100), 20)).toBe("word word word word…");
  });

  it("is empty for an empty note", () => {
    expect(notePreview("  \n ")).toBe("");
  });
});
