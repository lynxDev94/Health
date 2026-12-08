import "server-only";

import { cache } from "react";
import { z } from "zod";

import type { IsoDate } from "@/lib/dates/iso-date";
import {
  ACTIVITY_LEVELS,
  GOAL_DIRECTIONS,
  SEXES,
} from "@/lib/rules/nutrition/types";
import type { WeighIn } from "@/lib/rules/body/weight-trend";
import { createClient } from "@/lib/supabase/server";
import { ACCENTS, COLOR_MODES } from "@/lib/theme/accents";

import { ALSO_DO, EQUIPMENT, QUALITIES } from "./options";
import type { GoalProfile } from "./types";

const num = z.coerce.number();
// Unknown values (e.g. an option removed later) are dropped, never thrown.
const listOf = <T extends readonly [string, ...string[]]>(options: T) =>
  z
    .array(z.string())
    .catch([])
    .transform((list) =>
      list.filter((v): v is T[number] =>
        (options as readonly string[]).includes(v),
      ),
    );

const profileRowSchema = z.object({
  sex: z.enum(SEXES).nullable().catch(null),
  birth_year: num.nullable().catch(null),
  height_cm: num.nullable().catch(null),
  activity_level: z.enum(ACTIVITY_LEVELS).nullable().catch(null),
  training_days: num.nullable().catch(null),
  also_do: listOf(ALSO_DO),
  goal_direction: z.enum(GOAL_DIRECTIONS).nullable().catch(null),
  goal_weight_kg: num.nullable().catch(null),
  qualities: listOf(QUALITIES),
  goal_context: z.string().nullable().catch(null),
  equipment: listOf(EQUIPMENT),
  kettlebell_kg: z.array(num).catch([]),
  injuries: z.string().nullable().catch(null),
  deficit_kcal: num.catch(500),
  calorie_adjustment_kcal: num.catch(0),
  weigh_in_weekday: num.catch(1),
  theme: z.enum(ACCENTS).catch("ember"),
  color_mode: z.enum(COLOR_MODES).catch("dark"),
  onboarded_at: z.string().nullable().catch(null),
});

const PROFILE_COLUMNS =
  "sex, birth_year, height_cm, activity_level, training_days, also_do, goal_direction, goal_weight_kg, qualities, goal_context, equipment, kettlebell_kg, injuries, deficit_kcal, calorie_adjustment_kcal, weigh_in_weekday, theme, color_mode, onboarded_at";

/** The goal profile (all fields; null ones not set yet). */
export const getGoalProfile = cache(
  async (userId: string): Promise<GoalProfile> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error("Could not load your profile.");
    const row = profileRowSchema.parse(data ?? {});
    return {
      sex: row.sex,
      birthYear: row.birth_year,
      heightCm: row.height_cm,
      activityLevel: row.activity_level,
      trainingDays: row.training_days,
      alsoDo: row.also_do,
      goalDirection: row.goal_direction,
      goalWeightKg: row.goal_weight_kg,
      qualities: row.qualities,
      goalContext: row.goal_context,
      equipment: row.equipment,
      kettlebellKg: row.kettlebell_kg,
      injuries: row.injuries,
      deficitKcal: row.deficit_kcal,
      adjustmentKcal: row.calorie_adjustment_kcal,
      weighInWeekday: row.weigh_in_weekday,
      accent: row.theme,
      colorMode: row.color_mode,
      onboardedAt: row.onboarded_at,
    };
  },
);

export type WeighInRow = WeighIn & { id: string; waistCm: number | null };

const weighInRowSchema = z.object({
  id: z.string(),
  date: z.string(),
  weight_kg: num,
  waist_cm: num.nullable(),
});

/** All weigh-ins up to today, oldest first (weekly, so a few hundred rows at most). */
export const getWeighIns = cache(
  async (userId: string, today: IsoDate): Promise<WeighInRow[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("weigh_ins")
      .select("id, date, weight_kg, waist_cm")
      .eq("user_id", userId)
      .lte("date", today)
      .order("date")
      .limit(1000);
    if (error) throw new Error("Could not load weigh-ins.");
    return z
      .array(weighInRowSchema)
      .parse(data ?? [])
      .map((row) => ({
        id: row.id,
        date: row.date,
        weightKg: row.weight_kg,
        waistCm: row.waist_cm,
      }));
  },
);

/** The latest weigh-in on or before today (targets use it), or null. */
export const getLatestWeighIn = cache(
  async (userId: string, today: IsoDate): Promise<WeighInRow | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("weigh_ins")
      .select("id, date, weight_kg, waist_cm")
      .eq("user_id", userId)
      .lte("date", today)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error("Could not load your weight.");
    if (!data) return null;
    const row = weighInRowSchema.parse(data);
    return {
      id: row.id,
      date: row.date,
      weightKg: row.weight_kg,
      waistCm: row.waist_cm,
    };
  },
);

/** Date of the latest answered 4-week check-in, or null. */
export const getLastCheckin = cache(
  async (userId: string): Promise<IsoDate | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("target_checkins")
      .select("date")
      .eq("user_id", userId)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error("Could not load check-ins.");
    return data?.date ?? null;
  },
);
