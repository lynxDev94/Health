import { assertNumber } from "../guards";
import { LOAD_HIGH, LOAD_LOW } from "./swap-verdict";

/** ±20% against last week's load counts as a big change. */
export const LOAD_CHANGE = 0.2;

export type LoadLevel = "normal" | "high" | "low";

export type LoadStatus = {
  level: LoadLevel;
  /** what the week is compared with */
  basis: "last_week" | "target";
  /** rounded % change vs the basis, e.g. 35 or -40 */
  changePct: number;
};

/**
 * A week's projected load (done + still planned) against the week before's actual load,
 * or against the target when that week has nothing logged (first weeks, a break) or
 * isn't over yet (`lastWeek: null`, when looking at a future week).
 */
export function loadStatus(input: {
  projected: number;
  lastWeek: number | null;
  target: number;
}): LoadStatus {
  const { projected, lastWeek, target } = input;
  assertNumber("projected", projected, 0, Number.MAX_SAFE_INTEGER);
  if (lastWeek !== null) {
    assertNumber("lastWeek", lastWeek, 0, Number.MAX_SAFE_INTEGER);
  }
  assertNumber("target", target, 0, Number.MAX_SAFE_INTEGER);

  if (lastWeek !== null && lastWeek > 0) {
    const ratio = projected / lastWeek;
    return {
      level: levelOf(ratio, 1 - LOAD_CHANGE, 1 + LOAD_CHANGE),
      basis: "last_week",
      changePct: Math.round((ratio - 1) * 100),
    };
  }
  if (target === 0) return { level: "normal", basis: "target", changePct: 0 };
  const ratio = projected / target;
  return {
    level: levelOf(ratio, LOAD_LOW, LOAD_HIGH),
    basis: "target",
    changePct: Math.round((ratio - 1) * 100),
  };
}

function levelOf(ratio: number, low: number, high: number): LoadLevel {
  if (ratio > high) return "high";
  if (ratio < low) return "low";
  return "normal";
}
