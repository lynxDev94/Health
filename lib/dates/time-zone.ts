/** The zone used when a stored one is missing or unknown to this runtime. */
export const FALLBACK_TIME_ZONE = "UTC";

/** Whether `Intl` knows this IANA zone (aliases such as "Europe/Kiev" count). */
export function isValidTimeZone(zone: string): boolean {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The zone as `Intl` names it ("europe/vilnius" → "Europe/Vilnius"), or null when it is
 * unknown or a fixed offset ("+05:00"), which isn't a place and has no daylight saving.
 */
export function canonicalTimeZone(zone: string): string | null {
  if (!isValidTimeZone(zone)) return null;
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
  }).resolvedOptions().timeZone;
  return /^[+-]/.test(name) ? null : name;
}

/** The zone itself when valid, otherwise UTC: a bad profile value can't break a page. */
export function safeTimeZone(zone: string | null | undefined): string {
  return zone && isValidTimeZone(zone) ? zone : FALLBACK_TIME_ZONE;
}

let options: string[] | undefined;

/** All zones offered in Settings, sorted, with UTC first (built once per server). */
export function timeZoneOptions(): string[] {
  options ??= [
    FALLBACK_TIME_ZONE,
    ...Intl.supportedValuesOf("timeZone")
      .filter((zone) => zone !== FALLBACK_TIME_ZONE)
      .sort(),
  ];
  return options;
}
