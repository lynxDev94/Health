import {
  VIDEO_KINDS,
  VIDEO_LEVELS,
  type Video,
  type VideoKind,
  type VideoLevel,
} from "@/lib/follow-along/types";

export const LENGTHS = ["short", "medium", "long"] as const;
export type Length = (typeof LENGTHS)[number];

export const LENGTH_LABELS: Record<Length, string> = {
  short: "≤15 min",
  medium: "15–30 min",
  long: "30+ min",
};

/** Below this, the time played in the app isn't the workout: ask for the minutes. */
export const MIN_WATCHED_SECONDS = 60;

export type LibraryFilters = {
  kind: VideoKind | null;
  length: Length | null;
  level: VideoLevel | null;
};

/** Whole minutes as shown on the card: 10:34 is 11 min. */
export function videoMinutes(seconds: number): number {
  return Math.max(1, Math.round(seconds / 60));
}

/** ≤15, 16–30 and over 30 shown minutes. */
export function lengthOf(seconds: number): Length {
  const minutes = videoMinutes(seconds);
  if (minutes <= 15) return "short";
  return minutes <= 30 ? "medium" : "long";
}

/** Videos matching every filter that is set, shortest first. */
export function filterVideos(
  videos: readonly Video[],
  filters: LibraryFilters,
): Video[] {
  return videos
    .filter(
      (v) =>
        (filters.kind === null || v.kind === filters.kind) &&
        (filters.level === null || v.level === filters.level) &&
        (filters.length === null || lengthOf(v.seconds) === filters.length),
    )
    .sort((a, b) => a.seconds - b.seconds || a.title.localeCompare(b.title));
}

type SearchParams = Record<string, string | string[] | undefined>;

const pick = <T extends string>(
  allowed: readonly T[],
  value: string | string[] | undefined,
): T | null => allowed.find((a) => a === value) ?? null;

/** Filters from the picker's URL; anything unknown is no filter. */
export function parseFilters(params: SearchParams): LibraryFilters {
  return {
    kind: pick(VIDEO_KINDS, params.type),
    length: pick(LENGTHS, params.length),
    level: pick(VIDEO_LEVELS, params.level),
  };
}

/** The picker URL for a set of filters (only the ones that are set). */
export function filtersQuery(filters: LibraryFilters): string {
  const query = new URLSearchParams();
  if (filters.kind) query.set("type", filters.kind);
  if (filters.length) query.set("length", filters.length);
  if (filters.level) query.set("level", filters.level);
  const text = query.toString();
  return text ? `?${text}` : "";
}

/** The length filter for a planned session's minutes (none when not planned). */
export function lengthForMinutes(minutes: number | null): Length | null {
  return minutes === null ? null : lengthOf(minutes * 60);
}

/**
 * Seconds logged for a follow-along: the time it played in the app, never more than the
 * video's length (a replayed or looped video doesn't count twice).
 */
export function loggedSeconds(input: {
  watchedSeconds: number;
  videoSeconds: number;
}): number {
  return Math.max(
    0,
    Math.round(Math.min(input.watchedSeconds, input.videoSeconds)),
  );
}
