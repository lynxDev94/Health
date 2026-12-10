/**
 * A "contains" ILIKE value for a PostgREST `or(...)` filter, or null for an empty query.
 * Two layers of escaping: LIKE's own wildcards (% _ \) become literal, then the value is
 * double-quoted for PostgREST (\ and " escaped) so commas, dots and parentheses the user
 * typed can't change the filter. "*" is PostgREST's wildcard and has no escape: dropped.
 */
export function likePattern(query: string): string | null {
  const text = query.replace(/\*/g, "").trim().slice(0, 100);
  if (!text) return null;
  const like = text.replace(/[\\%_]/g, (char) => "\\" + char);
  const quoted = like.replace(/[\\"]/g, (char) => "\\" + char);
  return `"*${quoted}*"`;
}
