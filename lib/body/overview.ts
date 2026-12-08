import "server-only";

import { cache } from "react";

import type { IsoDate } from "@/lib/dates/iso-date";
import {
  getLastCheckin,
  getWeighIns,
  type WeighInRow,
} from "@/lib/profile/queries";
import { targetProfileFrom, targetsOrNull } from "@/lib/profile/targets";
import { getGoalProfile } from "@/lib/profile/queries";
import type { GoalProfile } from "@/lib/profile/types";
import {
  type Adjustment,
  suggestAdjustment,
} from "@/lib/rules/body/adjustment";
import {
  type TrendSummary,
  trendSummary,
  type WeeklyPoint,
  weeklySeries,
} from "@/lib/rules/body/weight-trend";
import type { DailyTargets } from "@/lib/rules/nutrition/daily-targets";

export type BodyOverview = {
  profile: GoalProfile;
  weighIns: WeighInRow[];
  series: WeeklyPoint[];
  trend: TrendSummary | null;
  targets: DailyTargets | null;
  checkin: Adjustment | null;
};

/** Everything Body & goals shows, and the check-in the server would accept. */
export const getBodyOverview = cache(
  async (userId: string, today: IsoDate): Promise<BodyOverview> => {
    const [profile, weighIns, lastCheckin] = await Promise.all([
      getGoalProfile(userId),
      getWeighIns(userId, today),
      getLastCheckin(userId),
    ]);
    const series = weeklySeries(weighIns);
    const trend = trendSummary(series);
    const targetProfile = targetProfileFrom(profile);
    const targets = targetsOrNull(
      targetProfile,
      trend?.latest.weightKg ?? null,
      today,
    );
    const checkin =
      targets && profile.goalDirection
        ? suggestAdjustment({
            direction: profile.goalDirection,
            series,
            firstWeighIn: weighIns[0]?.date ?? null,
            lastCheckin,
            today,
            currentKcal: targets.kcal,
            floorKcal: targets.floorKcal,
            adjustmentKcal: profile.adjustmentKcal,
          })
        : null;
    return { profile, weighIns, series, trend, targets, checkin };
  },
);
