import { assertInt } from "../guards";
import type { WeeklyTargets } from "./types";

export const LOAD_PER_TRAINING_DAY = 130;
const FAMILY_TARGET = 2;

/**
 * Starting weekly targets from "days per week" in onboarding: about half strength,
 * half conditioning (strength gets the odd day), one mobility session, 130 load a day.
 */
export function targetsFromTrainingDays(days: number): WeeklyTargets {
  assertInt("days", days, 1, 7);
  const strength = Math.ceil(days / 2);
  const family = Math.min(FAMILY_TARGET, strength);
  return {
    strength,
    conditioning: Math.floor(days / 2),
    mobility: 1,
    load: LOAD_PER_TRAINING_DAY * days,
    families: { push: family, pull: family, squat: family, hinge: family },
  };
}
