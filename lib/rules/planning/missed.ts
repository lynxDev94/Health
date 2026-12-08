import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import type { SessionType } from "@/lib/workouts/constants";

import type { PlanStatus } from "./types";

export type MissedCandidate = {
  id: string;
  date: IsoDate;
  type: SessionType | null;
  status: PlanStatus;
  /** set once the user answered the prompt for this day */
  missedHandledAt: string | null;
};

export type FinishedRef = { date: IsoDate; plannedSessionId: string | null };

/**
 * The most recent missed day to ask about: yesterday or earlier this week, a training
 * day still "planned", not answered before, and with no finished session that day or
 * linked to it. Null when there's nothing to ask.
 */
export function missedDay(input: {
  planned: readonly MissedCandidate[];
  finished: readonly FinishedRef[];
  today: IsoDate;
}): MissedCandidate | null {
  const yesterday = addDays(input.today, -1);
  const weekStart = startOfIsoWeek(input.today);
  const from = weekStart < yesterday ? weekStart : yesterday;
  const doneDates = new Set(input.finished.map((f) => f.date));
  const linked = new Set(input.finished.map((f) => f.plannedSessionId));

  const candidates = input.planned.filter(
    (day) =>
      day.date >= from &&
      day.date < input.today &&
      day.type !== null &&
      day.status === "planned" &&
      day.missedHandledAt === null &&
      !doneDates.has(day.date) &&
      !linked.has(day.id),
  );
  candidates.sort((a, b) => (a.date < b.date ? 1 : -1));
  return candidates[0] ?? null;
}
