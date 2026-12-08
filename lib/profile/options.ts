// Choices shown in onboarding and Body & goals. No imports beyond types: client
// components use these.
import type {
  ActivityLevel,
  GoalDirection,
  Sex,
} from "@/lib/rules/nutrition/types";

export const QUALITIES = [
  "strong",
  "fast",
  "flexible",
  "lean",
  "stamina",
] as const;
export type Quality = (typeof QUALITIES)[number];

export const EQUIPMENT = [
  "gym",
  "kettlebells",
  "dumbbells",
  "pull_up_bar",
  "bodyweight",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const ALSO_DO = ["shadowboxing", "youtube", "running", "yoga"] as const;
export type AlsoDo = (typeof ALSO_DO)[number];

/** Standard bell sizes, kg. */
export const KETTLEBELL_SIZES = [
  4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 44, 48,
] as const;

export const TRAINING_DAY_OPTIONS = [2, 3, 4, 5, 6] as const;
export const DEFICIT_OPTIONS = [300, 350, 400, 450, 500] as const;

export const SEX_LABELS: Record<Sex, string> = {
  male: "Male",
  female: "Female",
};

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  desk: "Desk job",
  on_feet: "On my feet",
  physical: "Physical work",
};

export const DIRECTION_LABELS: Record<GoalDirection, string> = {
  lose: "Lose fat",
  maintain: "Maintain",
  gain: "Build muscle",
};

export const QUALITY_LABELS: Record<Quality, string> = {
  strong: "Strong",
  fast: "Fast",
  flexible: "Flexible",
  lean: "Lean",
  stamina: "More stamina",
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  gym: "Gym",
  kettlebells: "Kettlebells",
  dumbbells: "Dumbbells",
  pull_up_bar: "Pull-up bar",
  bodyweight: "Just bodyweight",
};

export const ALSO_DO_LABELS: Record<AlsoDo, string> = {
  shadowboxing: "Shadowboxing",
  youtube: "YouTube workouts",
  running: "Running",
  yoga: "Yoga",
};

export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const GOAL_CONTEXT_MAX = 1000;
export const INJURIES_MAX = 500;
