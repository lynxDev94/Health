import { describe, expect, it } from "vitest";

import { NOTE_BODY_MAX, NOTE_TITLE_MAX } from "./constants";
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

  it("adds the checklist after the notes as Markdown lines", () => {
    const note = noteFromTask("Packing", "For the trip", [
      { text: "Passport", done: true },
      { text: "Charger\n cable", done: false },
    ]);
    expect(note.body).toBe(
      "For the trip\n\n- Passport (done)\n- Charger cable",
    );
  });

  it("keeps a checklist alone when there are no notes", () => {
    expect(
      noteFromTask("Packing", " ", [{ text: "Socks", done: false }]).body,
    ).toBe("- Socks");
  });

  it("cuts a body over the note limit with an ellipsis", () => {
    const body = noteFromTask("Long", "x".repeat(NOTE_BODY_MAX + 50)).body;
    expect(body).toHaveLength(NOTE_BODY_MAX);
    expect(body.endsWith("x…")).toBe(true);
  });

  it("never cuts an emoji in half", () => {
    const body = noteFromTask("Long", "🙂".repeat(NOTE_BODY_MAX)).body;
    expect(body.endsWith("🙂…")).toBe(true);
    expect(body.isWellFormed()).toBe(true);
    expect(body.length).toBeLessThanOrEqual(NOTE_BODY_MAX);
  });
});
