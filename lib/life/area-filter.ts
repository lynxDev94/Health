/**
 * The Projects area filter: an area id, "none" (No area) or null (all). Kept per device in
 * a cookie, so the server renders the filtered list on the first load (no flash).
 */
export type AreaFilter = string | null;

export const NO_AREA = "none";
export const AREA_FILTER_COOKIE = "life_projects_area";
const ONE_YEAR_S = 60 * 60 * 24 * 365;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A stored value as a filter: an area id or "none"; anything else means all. */
export function parseAreaFilter(value: string | undefined): AreaFilter {
  if (value === NO_AREA) return NO_AREA;
  return value !== undefined && UUID.test(value) ? value.toLowerCase() : null;
}

/** The cookie that remembers `filter` (or forgets it with null). */
export function areaFilterCookie(filter: AreaFilter): string {
  const base = `${AREA_FILTER_COOKIE}=${filter ?? ""}; Path=/life; SameSite=Lax`;
  return filter === null
    ? `${base}; Max-Age=0`
    : `${base}; Max-Age=${ONE_YEAR_S}`;
}

/** Remembers the filter on this device; if cookies are off, it just isn't remembered. */
export function saveAreaFilter(filter: AreaFilter): void {
  try {
    document.cookie = areaFilterCookie(filter);
  } catch {
    // Not remembered; the screen still filters until the next load.
  }
}

/** The stored filter when it still names an area (or No area) on screen; else all. */
export function validAreaFilter(
  stored: AreaFilter,
  areaIds: readonly string[],
  hasNoArea: boolean,
): AreaFilter {
  if (stored === NO_AREA) return hasNoArea ? NO_AREA : null;
  return stored !== null && areaIds.includes(stored) ? stored : null;
}
