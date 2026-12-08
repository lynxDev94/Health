import type { IsoDate } from "@/lib/dates/iso-date";
import { daysBetween } from "@/lib/dates/iso-date-math";

import { MAX_ADJUSTMENT_KCAL } from "../nutrition/calorie-target";
import type { GoalDirection } from "../nutrition/types";
import type { WeeklyPoint } from "./weight-trend";

export const CHECKIN_INTERVAL_DAYS = 28;
/** Less than this lost over the last 3 weekly weigh-ins counts as a stall. */
export const STALL_MIN_LOSS_KG = 0.2;
export const STALL_WEEKS = 3;
/** Losing more than this share of body weight per week (over 2 weeks) is too fast. */
export const FAST_LOSS_SHARE = 0.01;
export const FAST_WEEKS = 2;
export const ADJUSTMENT_STEP_KCAL = 150;
/** The latest weigh-in must be this recent for a suggestion. */
export const MAX_STALE_DAYS = 10;

export type AdjustmentKind = "stall" | "too_fast";
export type Adjustment = { kind: AdjustmentKind; deltaKcal: number };

/**
 * The 4-week check-in: a suggested calorie change, or null. Only for fat loss.
 * Due 28 days after the last answered check-in (or after the first weigh-in).
 */
export function suggestAdjustment(input: {
  direction: GoalDirection;
  series: readonly WeeklyPoint[];
  firstWeighIn: IsoDate | null;
  lastCheckin: IsoDate | null;
  today: IsoDate;
  currentKcal: number;
  floorKcal: number;
  /** Adjustments accepted so far (the total is capped at ±600 kcal). */
  adjustmentKcal: number;
}): Adjustment | null {
  if (input.direction !== "lose") return null;
  const since = input.lastCheckin ?? input.firstWeighIn;
  if (!since || daysBetween(since, input.today) < CHECKIN_INTERVAL_DAYS)
    return null;

  const latest = input.series.at(-1);
  if (!latest || daysBetween(latest.date, input.today) > MAX_STALE_DAYS)
    return null;

  const fastFrom = input.series.at(-1 - FAST_WEEKS);
  if (fastFrom) {
    const weeks = daysBetween(fastFrom.date, latest.date) / 7;
    const lossPerWeek = (fastFrom.weightKg - latest.weightKg) / weeks;
    if (lossPerWeek > FAST_LOSS_SHARE * latest.weightKg) {
      const raise = Math.min(
        ADJUSTMENT_STEP_KCAL,
        MAX_ADJUSTMENT_KCAL - input.adjustmentKcal,
      );
      return raise > 0 ? { kind: "too_fast", deltaKcal: raise } : null;
    }
  }

  const stallFrom = input.series.at(-1 - STALL_WEEKS);
  if (stallFrom && stallFrom.weightKg - latest.weightKg < STALL_MIN_LOSS_KG) {
    // Never below the floor or past the adjustment cap.
    const cut = Math.min(
      ADJUSTMENT_STEP_KCAL,
      input.currentKcal - input.floorKcal,
      MAX_ADJUSTMENT_KCAL + input.adjustmentKcal,
    );
    return cut > 0 ? { kind: "stall", deltaKcal: -cut } : null;
  }
  return null;
}
