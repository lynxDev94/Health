import type { DoneSession, Family, PlannedDay, WeeklyTargets } from "./types";

export const TARGETS: WeeklyTargets = {
  strength: 3,
  conditioning: 3,
  mobility: 1,
  load: 650,
  families: { push: 2, pull: 2, squat: 2, hinge: 2 },
};

export function plan(
  date: string,
  type: PlannedDay["type"],
  minutes: number | null,
  families: Family[] = [],
  extra: Partial<PlannedDay> = {},
): PlannedDay {
  return {
    id: `plan-${date}`,
    date,
    type,
    minutes,
    families,
    status: "planned",
    ...extra,
  };
}

export function done(
  date: string,
  type: DoneSession["type"],
  load: number,
  families: Family[] = [],
  id = `done-${date}`,
): DoneSession {
  return { id, date, type, load, families };
}
