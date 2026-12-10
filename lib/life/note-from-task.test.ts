import { describe, expect, it } from "vitest";

import { NOTE_TITLE_MAX } from "./constants";
import { noteFromTask } from "./note-from-task";

describe("noteFromTask", () => {
  it("keeps a short title and the body as they are", () => {
    expect(noteFromTask("Gift ideas", "Socks")).toEqual({
      title: "Gift ideas",
      body: "Socks",
    });
  });

  it("makes the title one line", () => {
    expect(noteFromTask("Gift\n  ideas ", "").title).toBe("Gift ideas");
  });

  it("cuts a long title at a word and keeps the full text in the body", () => {
    const long = "word ".repeat(40).trim();
    const note = noteFromTask(long, "Body");
    expect(note.title.length).toBeLessThanOrEqual(NOTE_TITLE_MAX);
    expect(note.title.endsWith("word…")).toBe(true);
    expect(note.body).toBe(`${long}\n\nBody`);
  });

  it("cuts a long title without spaces at the limit", () => {
    const note = noteFromTask("x".repeat(150), "");
    expect(note.title).toBe("x".repeat(NOTE_TITLE_MAX - 1) + "…");
    expect(note.body).toBe("x".repeat(150));
  });
});
