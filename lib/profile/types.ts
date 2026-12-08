import type {
  ActivityLevel,
  GoalDirection,
  Sex,
} from "@/lib/rules/nutrition/types";
import type { Accent, ColorMode } from "@/lib/theme/accents";

import type { AlsoDo, Equipment, Quality } from "./options";

export type GoalProfile = {
  sex: Sex | null;
  birthYear: number | null;
  heightCm: number | null;
  activityLevel: ActivityLevel | null;
  trainingDays: number | null;
  alsoDo: AlsoDo[];
  goalDirection: GoalDirection | null;
  goalWeightKg: number | null;
  qualities: Quality[];
  goalContext: string | null;
  equipment: Equipment[];
  kettlebellKg: number[];
  injuries: string | null;
  deficitKcal: number;
  adjustmentKcal: number;
  weighInWeekday: number;
  accent: Accent;
  colorMode: ColorMode;
  onboardedAt: string | null;
};
