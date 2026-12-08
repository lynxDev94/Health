import { z } from "zod";

import { optionalText, readForm, requiredNumber } from "@/lib/forms/fields";
import {
  ACTIVITY_LEVELS,
  GOAL_DIRECTIONS,
  SEXES,
} from "@/lib/rules/nutrition/types";
import { ACCENTS, COLOR_MODES } from "@/lib/theme/accents";

import {
  ALSO_DO,
  DEFICIT_OPTIONS,
  EQUIPMENT,
  GOAL_CONTEXT_MAX,
  INJURIES_MAX,
  KETTLEBELL_SIZES,
  QUALITIES,
} from "./options";

const pick = <T extends readonly [string, ...string[]]>(
  options: T,
  message: string,
) => z.enum(options, { error: message });

const uniqueList = <T extends z.ZodType>(item: T) =>
  z.array(item).transform((list) => [...new Set(list)]);

export const aboutSchema = z.object({
  sex: pick(SEXES, "Pick one."),
  birthYear: requiredNumber(
    z
      .number()
      .int("Enter a year.")
      .min(1920, "Enter a year after 1920.")
      .refine(
        (year) => year <= new Date().getUTCFullYear() - 13,
        "You need to be 13 or older.",
      ),
    "Enter your birth year.",
  ),
  heightCm: requiredNumber(
    z
      .number()
      .min(120, "Enter your height in cm.")
      .max(230, "Enter your height in cm."),
    "Enter your height.",
  ).transform((cm) => Math.round(cm * 10) / 10),
  activityLevel: pick(ACTIVITY_LEVELS, "Pick one."),
});

export const weightSchema = requiredNumber(
  z
    .number()
    .min(30, "Enter your weight in kg.")
    .max(300, "Enter your weight in kg."),
  "Enter your weight.",
).transform((kg) => Math.round(kg * 10) / 10);

export const goalSchema = z.object({
  goalDirection: pick(GOAL_DIRECTIONS, "Pick one."),
  goalWeightKg: requiredNumber(
    z.number().min(35, "Enter a goal in kg.").max(250, "Enter a goal in kg."),
    "Enter a goal weight.",
  ).transform((kg) => Math.round(kg * 10) / 10),
  qualities: uniqueList(z.enum(QUALITIES)),
  goalContext: optionalText(
    GOAL_CONTEXT_MAX,
    `Keep it under ${GOAL_CONTEXT_MAX} characters.`,
  ),
});

export const trainingSchema = z
  .object({
    trainingDays: requiredNumber(
      z
        .number()
        .int()
        .min(1, "Pick how many days.")
        .max(7, "Pick how many days."),
      "Pick how many days.",
    ),
    equipment: uniqueList(z.enum(EQUIPMENT)),
    kettlebellKg: uniqueList(
      z.coerce
        .number()
        .refine(
          (kg) => (KETTLEBELL_SIZES as readonly number[]).includes(kg),
          "Unknown bell size.",
        ),
    ),
    alsoDo: uniqueList(z.enum(ALSO_DO)),
    injuries: optionalText(
      INJURIES_MAX,
      `Keep it under ${INJURIES_MAX} characters.`,
    ),
  })
  .transform((form) => ({
    ...form,
    // Bell sizes only count when kettlebells are ticked.
    kettlebellKg: form.equipment.includes("kettlebells")
      ? form.kettlebellKg.sort((a, b) => a - b)
      : [],
  }));

export const lookSchema = z.object({
  accent: pick(ACCENTS, "Pick a colour."),
  colorMode: pick(COLOR_MODES, "Pick a mode."),
});

export const targetSettingsSchema = z.object({
  deficitKcal: requiredNumber(
    z
      .number()
      .int()
      .refine(
        (n) => (DEFICIT_OPTIONS as readonly number[]).includes(n),
        "Pick a deficit.",
      ),
    "Pick a deficit.",
  ),
  weighInWeekday: requiredNumber(z.number().int().min(1).max(7), "Pick a day."),
});

export const PROFILE_SECTIONS = [
  "about",
  "goal",
  "training",
  "targets",
] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

const SECTION_FIELDS: Record<
  ProfileSection | "look",
  { single?: readonly string[]; multi?: readonly string[] }
> = {
  about: {
    single: ["sex", "birthYear", "heightCm", "weightKg", "activityLevel"],
  },
  goal: {
    single: ["goalDirection", "goalWeightKg", "goalContext"],
    multi: ["qualities"],
  },
  training: {
    single: ["trainingDays", "injuries"],
    multi: ["equipment", "kettlebellKg", "alsoDo"],
  },
  targets: { single: ["deficitKcal", "weighInWeekday"] },
  look: { single: ["accent", "colorMode"] },
};

export function readSection(
  section: ProfileSection | "look",
  formData: FormData,
): Record<string, string | string[]> {
  return readForm(formData, SECTION_FIELDS[section]);
}

/** Goal weight must point the way of the goal (lose → below, gain → above). */
export function goalWeightError(
  direction: "lose" | "maintain" | "gain",
  goalKg: number,
  currentKg: number | null,
): string | null {
  if (currentKg === null) return null;
  if (direction === "lose" && goalKg >= currentKg)
    return `For fat loss, pick a goal below your current ${currentKg} kg.`;
  if (direction === "gain" && goalKg <= currentKg)
    return `To build muscle, pick a goal above your current ${currentKg} kg.`;
  return null;
}
