/**
 * The app's spaces: Health, Life, Money and Plan. A new one is one entry here, its
 * routes under its root, and its nav items (components/nav/nav-items.ts).
 */
export const SPACE_IDS = ["health", "life", "money", "plan"] as const;
export type SpaceId = (typeof SPACE_IDS)[number];

export type Space = {
  id: SpaceId;
  label: string;
  /** what it holds, for Settings' switches */
  description: string;
  /** where the space opens */
  root: string;
};

/** In the order Settings and the space menu list them. */
export const SPACES: readonly Space[] = [
  {
    id: "health",
    label: "Health",
    description: "Workouts, food, habits",
    root: "/",
  },
  {
    id: "life",
    label: "Life",
    description: "Tasks and projects (GTD)",
    root: "/life",
  },
  {
    id: "money",
    label: "Money",
    description: "Budget, bills, goals",
    root: "/money",
  },
  {
    id: "plan",
    label: "Plan",
    description: "Calendar, day view, repeating items",
    root: "/plan",
  },
];

/** Where the app opens: a space, or the space used last on this device. */
export const START_SPACES = ["last", ...SPACE_IDS] as const;
export type StartSpace = (typeof START_SPACES)[number];

/** A user's spaces (profiles.enabled_spaces, profiles.start_space). */
export type SpacePrefs = {
  /** at least one, in SPACES order */
  enabled: SpaceId[];
  /** a space that is on, or "last" */
  start: StartSpace;
};

/** What existing and new users get: everything but Plan, reopening where they left off. */
export const DEFAULT_SPACE_PREFS: SpacePrefs = {
  enabled: ["health", "life", "money"],
  start: "last",
};

/** Per-device cookie holding the last space used, so the app reopens there. */
export const SPACE_COOKIE = "space";
/**
 * Per-device copy of the user's SpacePrefs for proxy.ts, which can't read the profile
 * without a database round trip. The pages check the profile itself (requireAppUser).
 */
export const SPACE_PREFS_COOKIE = "space_prefs";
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

export function parseSpaceId(value: string | null | undefined): SpaceId | null {
  return SPACE_IDS.find((id) => id === value) ?? null;
}

/**
 * Stored prefs made safe: known spaces only, in SPACES order, at least one (Health when
 * nothing usable is stored), and a start space that is on (else "last").
 */
export function normalizeSpacePrefs(stored: {
  enabled: readonly string[] | null | undefined;
  start: string | null | undefined;
}): SpacePrefs {
  const wanted = new Set(stored.enabled ?? DEFAULT_SPACE_PREFS.enabled);
  const enabled = SPACE_IDS.filter((id) => wanted.has(id));
  if (enabled.length === 0) enabled.push("health");
  const start = parseSpaceId(stored.start);
  return {
    enabled,
    start: start !== null && enabled.includes(start) ? start : "last",
  };
}

/**
 * The space the app opens in: the start space, or with "last" the space used last on
 * this device while it is on, else the first space that is on.
 */
export function homeSpace(
  prefs: SpacePrefs,
  lastSpace: string | null | undefined,
): SpaceId {
  if (prefs.start !== "last") return prefs.start;
  const last = parseSpaceId(lastSpace);
  if (last !== null && prefs.enabled.includes(last)) return last;
  return prefs.enabled[0] ?? "health";
}

/**
 * Turns a space on or off. Turning off the start space makes the app open where it was
 * left off; the last space that is on can't be turned off (null).
 */
export function toggleSpace(
  prefs: SpacePrefs,
  id: SpaceId,
  on: boolean,
): SpacePrefs | null {
  const enabled = SPACE_IDS.filter((space) =>
    space === id ? on : prefs.enabled.includes(space),
  );
  if (enabled.length === 0) return null;
  return {
    enabled,
    start:
      prefs.start !== "last" && !enabled.includes(prefs.start)
        ? "last"
        : prefs.start,
  };
}

/**
 * SpacePrefs as the proxy's cookie value: "plan.health-plan". Only characters a cookie
 * value may hold unescaped, so the server's and the browser's copies compare equal.
 */
export function encodeSpacePrefs(prefs: SpacePrefs): string {
  return `${prefs.start}.${prefs.enabled.join("-")}`;
}

export function decodeSpacePrefs(value: string | undefined): SpacePrefs | null {
  if (!value) return null;
  const [start, enabled] = value.split(".");
  if (start === undefined || enabled === undefined) return null;
  return normalizeSpacePrefs({ start, enabled: enabled.split("-") });
}

/**
 * Where a request for the app's start page should go instead, or null to stay. Only a
 * full page load of "/" (opening the Home Screen app, a refresh, a typed URL) moves, to
 * the user's home space; in-app links to "/" are client navigations and never
 * redirect, so switching back to Health can't loop.
 */
export function startPageRedirect(request: {
  pathname: string;
  /** the Sec-Fetch-Mode header */
  fetchMode: string | null;
  /** the space cookie */
  lastSpace: string | undefined;
  /** the space_prefs cookie */
  prefs: string | undefined;
}): string | null {
  if (request.pathname !== "/" || request.fetchMode !== "navigate") return null;
  const prefs = decodeSpacePrefs(request.prefs) ?? DEFAULT_SPACE_PREFS;
  const { root } = spaceById(homeSpace(prefs, request.lastSpace));
  return root === "/" ? null : root;
}

/**
 * Where a page of a space that is off goes instead (its data is kept), or null when the
 * space is on or the page belongs to no space.
 */
export function offSpaceRedirect(
  pathname: string,
  prefs: SpacePrefs,
  lastSpace: string | null | undefined,
): string | null {
  const space = spaceOfPath(pathname);
  if (space === null || prefs.enabled.includes(space)) return null;
  return spaceById(homeSpace(prefs, lastSpace)).root;
}

/**
 * The space whose nav a page shows: its own, or for pages of no space (Settings) and
 * while the path streams in, Health if it is on, else the first space that is on.
 */
export function navSpace(
  pathname: string | null,
  enabled: readonly SpaceId[],
): SpaceId {
  const own = pathname === null ? null : spaceOfPath(pathname);
  if (own !== null) return own;
  return enabled.includes("health") ? "health" : (enabled[0] ?? "health");
}

function isUnder(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}
