const DISPLAY_NAME_MAX = 80;

/** Display name from Google user metadata, trimmed and capped; null if absent. */
export function displayNameFrom(
  metadata: Record<string, unknown>,
): string | null {
  const name = metadata.full_name ?? metadata.name;
  return typeof name === "string" && name.trim()
    ? name.trim().slice(0, DISPLAY_NAME_MAX)
    : null;
}
