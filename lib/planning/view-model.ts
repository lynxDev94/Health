import type { IsoDate } from "@/lib/dates/iso-date";
import {
  addDays,
  daysBetween,
  isoWeekday,
  startOfIsoWeek,
} from "@/lib/dates/iso-date-math";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";

import { FAMILY_LABELS } from "./constants";

export { TYPE_DOT, TYPE_OUTLINE } from "./type-styles";
import type { FinishedSession, PlannedRow } from "./queries";

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;
const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export function weekdayName(date: IsoDate): string {
  return WEEKDAY_NAMES[isoWeekday(date) - 1]!;
}

export type DoneItem = { id: string; label: string; detail: string };

export type PlanItem =
  | {
      kind: "session";
      id: string;
      type: SessionType;
      label: string;
      /** "Skipped", "Moved to Friday", "Swapped", "Moved from Tuesday" */
      badge: string | null;
      /** the session this day had before, and where it went */
      previous: Previous | null;
      /** skipped or moved away: shown muted, not as a missed day */
      inactive: boolean;
      lighten: string | null;
    }
  | {
      kind: "rest";
      id: string;
      label: string;
      badge: string | null;
      previous: Previous | null;
    };

/** "Pull A" + "Moved to Saturday" or "Replaced by Push A" */
export type Previous = { name: string; fate: string };

export type DayRow = {
  date: IsoDate;
  weekday: string;
  weekdayName: string;
  dayNumber: number;
  isToday: boolean;
  done: DoneItem[];
  plan: PlanItem | null;
  canSwap: boolean;
  canStart: boolean;
};

/** "Push day · gym", "Kettlebell · 30 min", "Rest · mobility 10 min". */
export function planLabel(
  row: Pick<PlannedRow, "type" | "title" | "routineName" | "minutes" | "note">,
): string {
  if (row.type === null) return row.note ? `Rest · ${row.note}` : "Rest";
  const typeLabel = SESSION_LABELS[row.type];
  if (row.routineName) return `${row.routineName} · ${typeLabel.toLowerCase()}`;
  const name = row.title ?? typeLabel;
  return row.minutes ? `${name} · ${row.minutes} min` : name;
}

/** A session's short name: the routine, the title, or the type ("Push A", "Kettlebell"). */
export function sessionName(
  row: Pick<PlannedRow, "title" | "routineName"> & { type: SessionType },
): string {
  return row.routineName ?? row.title ?? SESSION_LABELS[row.type];
}

/**
 * The session a day had before a swap or move, and where it went, so nothing silently
 * disappears: "Pull A · Moved to Saturday", "Pull A · Replaced by Push A".
 */
function previousFor(row: PlannedRow): Previous | null {
  const before = row.swappedFrom;
  if (!before?.type || row.status !== "planned") return null;
  const name = sessionName({ ...before, type: before.type });
  if (before.movedTo) {
    return { name, fate: `Moved to ${weekdayName(before.movedTo)}` };
  }
  const now = row.type ? sessionName({ ...row, type: row.type }) : "rest";
  return { name, fate: `Replaced by ${now}` };
}

function doneItem(session: FinishedSession): DoneItem {
  const minutes = Math.round((session.durationSeconds ?? 0) / 60);
  return {
    id: session.id,
    label: SESSION_LABELS[session.type],
    detail:
      session.rpe !== null
        ? `${minutes} min · RPE ${session.rpe}`
        : `${minutes} min`,
  };
}

function badgeFor(row: PlannedRow): string | null {
  if (row.status === "skipped") return "Skipped";
  if (row.status === "moved") {
    const to = row.swappedFrom?.movedTo;
    return to ? `Moved to ${weekdayName(to)}` : "Moved";
  }
  if (row.source === "swapped") return "Swapped";
  if (row.source === "moved") {
    const from = row.swappedFrom?.movedFrom;
    return from ? `Moved from ${weekdayName(from)}` : "Moved here";
  }
  return null;
}

function planItem(row: PlannedRow): PlanItem {
  if (row.type === null) {
    return {
      kind: "rest",
      id: row.id,
      label: planLabel(row),
      badge: badgeFor(row),
      previous: previousFor(row),
    };
  }
  return {
    kind: "session",
    id: row.id,
    type: row.type,
    label: planLabel(row),
    badge: badgeFor(row),
    previous: previousFor(row),
    inactive: row.status !== "planned",
    lighten:
      row.lightenFamily && row.lightenPct
        ? `${FAMILY_LABELS[row.lightenFamily]} at about ${row.lightenPct} %`
        : null,
  };
}

/**
 * The week's seven rows. A planned session is hidden once a session was finished that
 * day (the done line says what happened); it can be swapped from today on, and
 * started today.
 */
export function weekRows(input: {
  weekStart: IsoDate;
  planned: readonly PlannedRow[];
  finished: readonly FinishedSession[];
  today: IsoDate;
}): DayRow[] {
  return WEEKDAYS.map((weekday, index) => {
    const date = addDays(input.weekStart, index);
    const done = input.finished.filter((s) => s.date === date);
    const row = input.planned.find((p) => p.date === date) ?? null;
    const fulfilled = done.length > 0;
    const plan =
      row && !(fulfilled && row.type !== null) ? planItem(row) : null;
    const open = row !== null && row.status === "planned" && !fulfilled;
    return {
      date,
      weekday,
      weekdayName: WEEKDAY_NAMES[index]!,
      dayNumber: Number(date.slice(8, 10)),
      isToday: date === input.today,
      done: done.map(doneItem),
      plan,
      canSwap: open && date >= input.today,
      canStart: open && date === input.today && row.type !== null,
    };
  });
}

export type MonthCell = {
  date: IsoDate;
  dayNumber: number;
  inMonth: boolean;
  isToday: boolean;
  /** one per finished session */
  done: SessionType[];
  /** the planned session still ahead or missed */
  planned: SessionType | null;
};

/** First and last day of the Monday-to-Sunday grid that covers a month ("YYYY-MM"). */
export function monthGridRange(month: string): { from: IsoDate; to: IsoDate } {
  const first = `${month}-01`;
  const next = nextMonth(month);
  const last = addDays(`${next}-01`, -1);
  return { from: startOfIsoWeek(first), to: addDays(startOfIsoWeek(last), 6) };
}

export function nextMonth(month: string): string {
  const [year, m] = month.split("-").map(Number) as [number, number];
  return m === 12
    ? `${year + 1}-01`
    : `${year}-${String(m + 1).padStart(2, "0")}`;
}

export function previousMonth(month: string): string {
  const [year, m] = month.split("-").map(Number) as [number, number];
  return m === 1
    ? `${year - 1}-12`
    : `${year}-${String(m - 1).padStart(2, "0")}`;
}

export function monthCells(input: {
  month: string;
  planned: readonly PlannedRow[];
  finished: readonly FinishedSession[];
  today: IsoDate;
}): MonthCell[] {
  const { from, to } = monthGridRange(input.month);
  const cells: MonthCell[] = [];
  for (let i = 0; i <= daysBetween(from, to); i++) {
    const date = addDays(from, i);
    const done = input.finished
      .filter((s) => s.date === date)
      .map((s) => s.type);
    const row = input.planned.find((p) => p.date === date);
    cells.push({
      date,
      dayNumber: Number(date.slice(8, 10)),
      inMonth: date.startsWith(input.month),
      isToday: date === input.today,
      done,
      planned:
        row?.type && row.status === "planned" && done.length === 0
          ? row.type
          : null,
    });
  }
  return cells;
}

/** Sessions done and planned in the month (active plan days plus unplanned extras). */
export function monthSessionCounts(
  month: string,
  planned: readonly PlannedRow[],
  finished: readonly FinishedSession[],
): { done: number; planned: number } {
  const inMonth = (date: IsoDate) => date.startsWith(month);
  const done = finished.filter((s) => inMonth(s.date));
  const activeDates = new Set(
    planned
      .filter(
        (p) => inMonth(p.date) && p.type !== null && p.status === "planned",
      )
      .map((p) => p.date),
  );
  const extra = done.filter((s) => !activeDates.has(s.date)).length;
  return {
    done: done.length,
    planned: Math.max(done.length, activeDates.size + extra),
  };
}
