import type { IsoDate } from "@/lib/dates/iso-date";
import { daysBetween } from "@/lib/dates/iso-date-math";

import type { Family } from "./types";

/** Sessions one day apart or on the same day are under 48 h of rest. */
export const RECOVERY_DAYS = 1;

export type RecoverySession = {
  id: string;
  date: IsoDate;
  families: readonly Family[];
  done: boolean;
};

export type RecoveryConflict = {
  a: RecoverySession;
  b: RecoverySession;
  family: Family;
  /** a finished session is involved: changing the plan can't fix it */
  withDone: boolean;
};

/**
 * Every pair of sessions (done or planned) that trains the same family less than 48 h
 * apart (dates at most one day apart). Two days apart is enough rest.
 */
export function recoveryConflicts(
  sessions: readonly RecoverySession[],
): RecoveryConflict[] {
  const conflicts: RecoveryConflict[] = [];
  for (let i = 0; i < sessions.length; i++) {
    for (let j = i + 1; j < sessions.length; j++) {
      const a = sessions[i]!;
      const b = sessions[j]!;
      if (Math.abs(daysBetween(a.date, b.date)) > RECOVERY_DAYS) continue;
      for (const family of a.families) {
        if (b.families.includes(family)) {
          conflicts.push({ a, b, family, withDone: a.done || b.done });
        }
      }
    }
  }
  return conflicts;
}
