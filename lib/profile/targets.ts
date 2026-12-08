import "server-only";

import { cache } from "react";

import type { IsoDate } from "@/lib/dates/iso-date";
import {
  type DailyTargets,
  dailyTargets,
  type TargetProfile,
} from "@/lib/rules/nutrition/daily-targets";

import { getGoalProfile, getLatestWeighIn } from "./queries";
import type { GoalProfile } from "./types";

/** The profile fields the targets need, or null while any is missing. */
export function targetProfileFrom(profile: GoalProfile): TargetProfile | null {
  const {
    sex,
    birthYear,
    heightCm,
    activityLevel,
    trainingDays,
    goalDirection,
    goalWeightKg,
  } = profile;
  if (
    sex === null ||
    birthYear === null ||
    heightCm === null ||
    activityLevel === null ||
    trainingDays === null ||
    goalDirection === null ||
    goalWeightKg === null
  )
    return null;
  return {
    sex,
    birthYear,
    heightCm,
    activityLevel,
    trainingDays,
    goalDirection,
    goalWeightKg,
    deficitKcal: profile.deficitKcal,
    adjustmentKcal: profile.adjustmentKcal,
  };
}

/**
 * dailyTargets, or null when the stored values are outside what the formulas accept
 * (an extreme but valid profile must not take every page down).
 */
export function targetsOrNull(
  profile: TargetProfile | null,
  weightKg: number | null,
  today: IsoDate,
): DailyTargets | null {
  if (!profile || weightKg === null) return null;
  try {
    return dailyTargets(profile, weightKg, today);
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

export type UserTargets = {
  targets: DailyTargets | null;
  profile: GoalProfile;
  latestWeightKg: number | null;
};

/** Today's calorie and protein targets from the profile and the latest weigh-in. */
export const getUserTargets = cache(
  async (userId: string, today: IsoDate): Promise<UserTargets> => {
    const [profile, latest] = await Promise.all([
      getGoalProfile(userId),
      getLatestWeighIn(userId, today),
    ]);
    const targetProfile = targetProfileFrom(profile);
    return {
      profile,
      latestWeightKg: latest?.weightKg ?? null,
      targets: targetsOrNull(targetProfile, latest?.weightKg ?? null, today),
    };
  },
);
