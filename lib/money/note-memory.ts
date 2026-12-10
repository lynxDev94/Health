/** How notes are compared: trimmed, single spaces, ignoring case. */
export function noteKey(note: string): string {
  return note.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Note → category of the latest expense with that note ("Rimi" → Groceries). `expenses`
 * come newest first; notes that are empty or whose category is gone are skipped.
 */
export function buildNoteMemory(
  expenses: readonly { note: string | null; categoryId: string }[],
  liveCategoryIds: ReadonlySet<string>,
): Record<string, string> {
  const memory: Record<string, string> = {};
  for (const { note, categoryId } of expenses) {
    if (!note || !liveCategoryIds.has(categoryId)) continue;
    const key = noteKey(note);
    if (key && !(key in memory)) memory[key] = categoryId;
  }
  return memory;
}

/** The remembered category for what's typed, or null. */
export function categoryForNote(
  note: string,
  memory: Readonly<Record<string, string>>,
): string | null {
  const key = noteKey(note);
  return key ? (memory[key] ?? null) : null;
}
