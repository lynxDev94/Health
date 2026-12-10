import { NOTE_BODY_MAX, NOTE_TITLE_MAX } from "./constants";

type ChecklistLine = { text: string; done: boolean };

/**
 * A task turned into a note (inbox processing's "Note", the task sheet's "Convert to
 * note"). Titles are one line; a task title longer than a note title is cut at a word
 * for the title and kept whole at the top of the body. The task's notes come next, then
 * its checklist as a Markdown list ("Passport (done)"). A body over the note limit is cut with "…" rather
 * than refusing the convert.
 */
export function noteFromTask(
  taskTitle: string,
  notes: string,
  checklist: readonly ChecklistLine[] = [],
): { title: string; body: string } {
  const full = taskTitle.replace(/\s+/g, " ").trim();
  const items = checklist
    .map((item) => `- ${oneLine(item.text)}${item.done ? " (done)" : ""}`)
    .join("\n");
  const rest = [notes.trim(), items].filter(Boolean).join("\n\n");
  if (full.length <= NOTE_TITLE_MAX) return { title: full, body: cap(rest) };

  const cut = full.slice(0, NOTE_TITLE_MAX - 1);
  const atWord = cut.lastIndexOf(" ");
  const title =
    (atWord > NOTE_TITLE_MAX / 2 ? cut.slice(0, atWord) : cut) + "…";
  return { title, body: cap(rest ? `${full}\n\n${rest}` : full) };
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function cap(body: string): string {
  if (body.length <= NOTE_BODY_MAX) return body;
  let cut = body.slice(0, NOTE_BODY_MAX - 1);
  // Never half an emoji: drop a lone high surrogate at the edge.
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return cut + "…";
}
