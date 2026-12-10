import { NOTE_TITLE_MAX } from "./constants";

/**
 * An inbox item turned into a note. Titles are one line; a task title longer than a
 * note title is cut at a word for the title and kept whole at the top of the body.
 */
export function noteFromTask(
  taskTitle: string,
  body: string,
): { title: string; body: string } {
  const full = taskTitle.replace(/\s+/g, " ").trim();
  if (full.length <= NOTE_TITLE_MAX) return { title: full, body };

  const cut = full.slice(0, NOTE_TITLE_MAX - 1);
  const atWord = cut.lastIndexOf(" ");
  const title =
    (atWord > NOTE_TITLE_MAX / 2 ? cut.slice(0, atWord) : cut) + "…";
  return { title, body: body ? `${full}\n\n${body}` : full };
}
