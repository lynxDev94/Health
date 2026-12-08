import type { IsoDate } from "@/lib/dates/iso-date";

import type { LoggedSet } from "./types";

export type ExerciseEntry = {
  sessionId: string;
  date: IsoDate;
  /** ISO timestamp; orders two sessions on the same day */
  startedAt: string;
  targetReps: number | null;
  sets: readonly LoggedSet[];
};

/**
 * The most recent earlier entry for an exercise that has at least one completed set.
 * The current session is skipped, so "last time" never shows today's own sets.
 */
export function lastTime(
  entries: readonly ExerciseEntry[],
  currentSessionId: string | null,
): ExerciseEntry | null {
  let latest: ExerciseEntry | null = null;
  for (const entry of entries) {
    if (entry.sessionId === currentSessionId) continue;
    if (!entry.sets.some((set) => set.done)) continue;
    if (latest === null || isLater(entry, latest)) latest = entry;
  }
  return latest;
}

/** Entries with completed sets, newest first (input for the progression rule). */
export function completedHistory(
  entries: readonly ExerciseEntry[],
  currentSessionId: string | null,
): ExerciseEntry[] {
  return entries
    .filter(
      (e) => e.sessionId !== currentSessionId && e.sets.some((s) => s.done),
    )
    .sort((a, b) => (isLater(a, b) ? -1 : isLater(b, a) ? 1 : 0));
}

function isLater(a: ExerciseEntry, b: ExerciseEntry): boolean {
  if (a.date !== b.date) return a.date > b.date;
  return Date.parse(a.startedAt) > Date.parse(b.startedAt);
}
