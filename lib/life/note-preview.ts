const MARKDOWN_SYNTAX = /^#{1,6}\s+|^[-*+]\s+|^\d+\.\s+|^>\s?|[*_`~]+/gm;
const LINK = /!?\[([^\]]*)\]\([^)]*\)/g;

/** A note's first lines as plain text for the Notes list (Markdown marks removed). */
export function notePreview(body: string, max = 160): string {
  const text = body
    .slice(0, max * 3)
    .replace(LINK, "$1")
    .replace(MARKDOWN_SYNTAX, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
