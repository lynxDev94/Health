/**
 * The app's spaces: Health, Life and Money. A new one is one entry here,
 * its routes under its root, and its nav items (components/nav/nav-items.ts).
 */
export const SPACE_IDS = ["health", "life", "money"] as const;
export type SpaceId = (typeof SPACE_IDS)[number];

export type Space = {
  id: SpaceId;
  label: string;
  /** where the space opens */
  root: string;
};

export const SPACES: readonly Space[] = [
  { id: "health", label: "Health", root: "/" },
  { id: "life", label: "Life", root: "/life" },
  { id: "money", label: "Money", root: "/money" },
];

/** Per-device cookie holding the last space used, so the app reopens there. */
export const SPACE_COOKIE = "space";
export const SPACE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Pages that belong to no space (they keep the last space as it is). */
const SHARED_PATHS = ["/settings"];

export function spaceById(id: SpaceId): Space {
  const space = SPACES.find((s) => s.id === id);
  if (!space) throw new Error(`Unknown space: ${id}`);
  return space;
}

/** The space a path belongs to, or null for shared pages like Settings. */
export function spaceOfPath(pathname: string): SpaceId | null {
  if (SHARED_PATHS.some((path) => isUnder(pathname, path))) return null;
  const owner = SPACES.find(
    (space) => space.root !== "/" && isUnder(pathname, space.root),
  );
  return owner?.id ?? "health";
}

export function parseSpaceId(value: string | undefined): SpaceId | null {
  return SPACE_IDS.find((id) => id === value) ?? null;
}

/**
 * Where a request for the app's start page should go instead, or null to stay. Only a
 * full page load of "/" (opening the Home Screen app, a refresh, a typed URL) moves to
 * the last space; in-app links to "/" are client navigations and never redirect, so
 * switching back to Health can't loop.
 */
export function lastSpaceRedirect(request: {
  pathname: string;
  /** the Sec-Fetch-Mode header */
  fetchMode: string | null;
  /** the space cookie */
  lastSpace: string | undefined;
}): string | null {
  if (request.pathname !== "/" || request.fetchMode !== "navigate") return null;
  const last = parseSpaceId(request.lastSpace);
  if (last === null) return null;
  const { root } = spaceById(last);
  return root === "/" ? null : root;
}

function isUnder(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}
