import type { IsoDate } from "@/lib/dates/iso-date";
import type { SessionType } from "@/lib/workouts/constants";

import { LIGHTEN_PCT } from "./lighten";
import { type RecoverySession, recoveryConflicts } from "./recovery";
import type {
  DoneSession,
  Family,
  PlannedDay,
  SwapReason,
  WeeklyTargets,
} from "./types";
import { remainingPlan, weeklyProgress } from "./weekly-progress";

export { SWAP_REASONS, type SwapReason } from "./types";

/** Load within 90–115 % of the target is on target; under 70 % is too little. */
export const LOAD_LOW = 0.9;
export const LOAD_HIGH = 1.15;
export const LOAD_TOO_LOW = 0.7;

export type Replacement =
  | {
      kind: "session";
      type: SessionType;
      minutes: number;
      families: readonly Family[];
    }
  | { kind: "rest" }
  /** move the planned session to another (later) day; this day becomes rest */
  | { kind: "move"; toDate: IsoDate };

export type CheckStatus = "ok" | "warn" | "bad";

export type LoadCheck = {
  key: "load";
  status: CheckStatus;
  projected: number;
  target: number;
};
export type PatternCheck = {
  key: "patterns";
  status: CheckStatus;
  /** families the week would fall short on */
  short: Family[];
};
export type RecoveryIssue = {
  date: IsoDate;
  family: Family;
  withDone: boolean;
};
export type RecoveryCheck = {
  key: "recovery";
  status: CheckStatus;
  issues: RecoveryIssue[];
};
export type SwapCheck = LoadCheck | PatternCheck | RecoveryCheck;

/** Train `family` lighter on that planned day: the swap's suggested change. */
export type LightenChange = {
  kind: "lighten";
  date: IsoDate;
  plannedSessionId: string;
  family: Family;
  intensityPct: number;
};

export type Verdict = "ok" | "ok_with_change" | "bad";

export type SwapResult = {
  verdict: Verdict;
  checks: [LoadCheck, PatternCheck, RecoveryCheck];
  changes: LightenChange[];
};

export type SwapInput = {
  targets: WeeklyTargets;
  done: readonly DoneSession[];
  /** the week's planned days; must include the day being swapped */
  planned: readonly PlannedDay[];
  targetDate: IsoDate;
  replacement: Replacement;
  reason: SwapReason | null;
  today: IsoDate;
};

/**
 * Checks a day swap against the week, from numbers only.
 *
 * - "bad" (shown as "Not recommended"): the swap trains a family within 48 h of a
 *   session already done, trains one planned day twice in two families, or cuts the
 *   projected load under 70 % of the target. Rest for low energy is never "bad".
 * - "ok_with_change": every new recovery conflict is with a future planned session;
 *   the change lightens that family on that day.
 * - "ok" otherwise. Load and pattern shortfalls show as warnings.
 */
export function swapVerdict(input: SwapInput): SwapResult {
  const { targets, done, today } = input;
  const after = applyReplacement(input);
  const changedIds = changedDayIds(input);

  const before = weeklyProgress({
    targets,
    done,
    planned: input.planned,
    today,
  });
  const projected = weeklyProgress({ targets, done, planned: after, today });

  const restForLowEnergy =
    input.replacement.kind === "rest" && input.reason === "low_energy";
  const load = loadCheck(
    projected.load.projected,
    before.load.projected,
    targets.load,
    restForLowEnergy,
  );

  const short = (Object.keys(projected.families) as Family[]).filter(
    (family) =>
      projected.families[family].projected < projected.families[family].target,
  );
  const patterns: PatternCheck = {
    key: "patterns",
    status: short.length > 0 ? "warn" : "ok",
    short,
  };

  const { recovery, changes } = recoveryCheck(
    newConflicts(input.planned, after, done, today, changedIds),
  );

  const verdict: Verdict =
    load.status === "bad" || recovery.status === "bad"
      ? "bad"
      : changes.length > 0
        ? "ok_with_change"
        : "ok";
  return { verdict, checks: [load, patterns, recovery], changes };
}

function loadCheck(
  projected: number,
  before: number,
  target: number,
  restForLowEnergy: boolean,
): LoadCheck {
  const ratio = target > 0 ? projected / target : 1;
  let status: CheckStatus = "ok";
  if (ratio < LOAD_LOW || ratio > LOAD_HIGH) status = "warn";
  // Too little is only the swap's fault if it lowered the load.
  if (ratio < LOAD_TOO_LOW && projected < before && !restForLowEnergy) {
    status = "bad";
  }
  return { key: "load", status, projected, target };
}

/** The week's plan with the swap applied. */
export function applyReplacement(input: SwapInput): PlannedDay[] {
  const { planned, targetDate, replacement } = input;
  const original = planned.find((day) => day.date === targetDate);
  return planned.map((day) => {
    if (day.date === targetDate) {
      if (replacement.kind === "session") {
        return {
          ...day,
          type: replacement.type,
          minutes: replacement.minutes,
          families: replacement.families,
          status: "planned",
        };
      }
      return {
        ...day,
        type: null,
        minutes: null,
        families: [],
        status: "planned",
      };
    }
    if (
      replacement.kind === "move" &&
      day.date === replacement.toDate &&
      original
    ) {
      return {
        ...day,
        type: original.type,
        minutes: original.minutes,
        families: original.families,
        status: "planned",
      };
    }
    return day;
  });
}

function changedDayIds(input: SwapInput): Set<string> {
  const ids = new Set<string>();
  for (const day of input.planned) {
    if (day.date === input.targetDate) ids.add(day.id);
    if (
      input.replacement.kind === "move" &&
      day.date === input.replacement.toDate
    ) {
      ids.add(day.id);
    }
  }
  return ids;
}

type Conflict = {
  changed: RecoverySession;
  other: RecoverySession;
  family: Family;
};

/** Conflicts touching a changed day after the swap that weren't there before. */
function newConflicts(
  beforePlan: readonly PlannedDay[],
  afterPlan: readonly PlannedDay[],
  done: readonly DoneSession[],
  today: IsoDate,
  changedIds: Set<string>,
): Conflict[] {
  const involving = (plan: readonly PlannedDay[]) =>
    recoveryConflicts(recoverySessions(plan, done, today)).flatMap((c) => {
      if (changedIds.has(c.a.id) && !changedIds.has(c.b.id)) {
        return [{ changed: c.a, other: c.b, family: c.family }];
      }
      if (changedIds.has(c.b.id) && !changedIds.has(c.a.id)) {
        return [{ changed: c.b, other: c.a, family: c.family }];
      }
      return [];
    });
  const key = (c: Conflict) => `${c.other.id}|${c.family}`;
  const existing = new Set(involving(beforePlan).map(key));
  return involving(afterPlan).filter((c) => !existing.has(key(c)));
}

function recoverySessions(
  plan: readonly PlannedDay[],
  done: readonly DoneSession[],
  today: IsoDate,
): RecoverySession[] {
  return [
    ...done.map((s) => ({
      id: s.id,
      date: s.date,
      families: s.families,
      done: true,
    })),
    ...remainingPlan(plan, done, today).map((d) => ({
      id: d.id,
      date: d.date,
      families: d.families,
      done: false,
    })),
  ];
}

function recoveryCheck(conflicts: Conflict[]): {
  recovery: RecoveryCheck;
  changes: LightenChange[];
} {
  const changes: LightenChange[] = [];
  const issues: RecoveryIssue[] = [];
  let unfixable = false;
  for (const { other, family } of conflicts) {
    issues.push({ date: other.date, family, withDone: other.done });
    if (other.done) {
      unfixable = true;
    } else if (changes.some((change) => change.plannedSessionId === other.id)) {
      // One planned day can be lightened in one family only.
      unfixable = true;
    } else {
      changes.push({
        kind: "lighten",
        date: other.date,
        plannedSessionId: other.id,
        family,
        intensityPct: LIGHTEN_PCT,
      });
    }
  }
  const status: CheckStatus = unfixable
    ? "bad"
    : issues.length > 0
      ? "warn"
      : "ok";
  return {
    recovery: { key: "recovery", status, issues },
    changes: unfixable ? [] : changes,
  };
}
