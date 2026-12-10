/** Checklist helpers shared by the server and the task sheet (no imports: client-safe). */

type Item = { done: boolean };

/** "2/5" for a task row, or null without a checklist. */
export function checklistProgress(items: readonly Item[]): string | null {
  if (items.length === 0) return null;
  return `${items.filter((item) => item.done).length}/${items.length}`;
}

/** The same for screen readers: "Checklist 2 of 5". */
export function checklistProgressLabel(items: readonly Item[]): string | null {
  if (items.length === 0) return null;
  return `Checklist ${items.filter((item) => item.done).length} of ${items.length}`;
}

/** `items` with the one at `index` moved one place up (-1) or down (+1). */
export function moveItem<T>(
  items: readonly T[],
  index: number,
  by: -1 | 1,
): T[] {
  const target = index + by;
  if (
    index < 0 ||
    index >= items.length ||
    target < 0 ||
    target >= items.length
  )
    return [...items];
  const next = [...items];
  [next[index], next[target]] = [next[target] as T, next[index] as T];
  return next;
}
