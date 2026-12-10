/** Which projects a Projects screen shows: one status, and an area (or none) when filtered. */
export type ProjectScope = {
  status: string;
  /** an area id, "none" for projects without one, null for all */
  area: string | null;
};

/** The ids of the projects in `scope`, in their order. */
export function projectsInScope(
  projects: readonly { id: string; status: string; areaId: string | null }[],
  scope: ProjectScope,
): string[] {
  return projects
    .filter(
      (p) =>
        p.status === scope.status &&
        (scope.area === null ||
          (scope.area === "none"
            ? p.areaId === null
            : p.areaId === scope.area)),
    )
    .map((p) => p.id);
}

/**
 * The order to show: `known` (a move not yet back from the server) limited to the rows
 * still there, then any new rows in the server's order. Rows never vanish because a
 * local order is stale (an Undo after the list changed, a filter switched mid-save).
 */
export function reconcileOrder(
  known: readonly string[],
  serverOrder: readonly string[],
): string[] {
  const present = new Set(serverOrder);
  const kept = known.filter((id) => present.has(id));
  const keptSet = new Set(kept);
  return [...kept, ...serverOrder.filter((id) => !keptSet.has(id))];
}

/** A new row goes last: 10 after the highest position (10 for the first). */
export function appendPosition(positions: Iterable<number>): number {
  let highest = 0;
  for (const position of positions) highest = Math.max(highest, position);
  return highest + 10;
}

/** The order with `id` one place up (-1) or down (1); null when it can't move. */
export function moveBy(
  order: readonly string[],
  id: string,
  delta: -1 | 1,
): string[] | null {
  const from = order.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return null;
  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
