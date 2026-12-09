import "server-only";

import { cache } from "react";
import { z } from "zod";

import { addDays } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import { createClient } from "@/lib/supabase/server";

import {
  HABIT_FREQUENCIES,
  HABIT_TYPES,
  type Habit,
  type HabitLog,
  type IsoWeekday,
} from "./types";

/** Enough history for long streaks, "best" streaks and the 5-week heatmap. */
const HISTORY_DAYS = 400;

const HABIT_COLUMNS =
  "id, name, type, target, unit, step, frequency, per_week_target, days, challenge_days, start_date";

const habitRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(HABIT_TYPES),
  target: z.coerce.number().nullable(),
  unit: z.string().nullable(),
  step: z.coerce.number().nullable(),
  frequency: z.enum(HABIT_FREQUENCIES),
  per_week_target: z.number().nullable(),
  days: z.array(z.number().int().min(1).max(7)).nullable(),
  challenge_days: z.number().nullable(),
  start_date: z.string(),
});

const logRowSchema = z.object({
  habit_id: z.string(),
  date: z.string(),
  value: z.coerce.number().nullable(),
  slip: z.boolean(),
});

function toHabit(row: z.infer<typeof habitRowSchema>): Habit {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    target: row.target,
    unit: row.unit,
    step: row.step,
    frequency: row.frequency,
    perWeekTarget: row.per_week_target,
    days: row.days as IsoWeekday[] | null,
    challengeDays: row.challenge_days,
    startDate: row.start_date,
  };
}

function toLog(row: z.infer<typeof logRowSchema>): HabitLog {
  return {
    habitId: row.habit_id,
    date: row.date,
    value: row.value,
    slip: row.slip,
  };
}

export type HabitsData = {
  habits: Habit[];
  /** Logs from the last HISTORY_DAYS days (heatmap, week cells, do/amount streaks). */
  logs: HabitLog[];
  /** Latest slip per habit, however old: avoid streaks don't depend on the window. */
  lastSlips: ReadonlyMap<string, IsoDate>;
};

const lastSlipRowSchema = z.object({ habit_id: z.string(), date: z.string() });

const LOG_COLUMNS = "habit_id, date, value, slip";
/** PostgREST caps a response at 1000 rows by default; page through anything longer. */
const PAGE_SIZE = 1000;

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function fetchLogsBetween(
  supabase: ServerClient,
  userId: string,
  from: IsoDate,
  to: IsoDate,
): Promise<{ data: unknown[]; error: unknown }> {
  const rows: unknown[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("habit_logs")
      .select(LOG_COLUMNS)
      .eq("user_id", userId)
      .gte("date", from)
      .lte("date", to)
      .order("date", { ascending: false })
      .order("habit_id")
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) return { data: rows, error };
    rows.push(...data);
    if (data.length < PAGE_SIZE) return { data: rows, error: null };
  }
}

/**
 * Active habits and their logs for the signed-in user. RLS scopes every row to
 * the caller; `userId` only narrows the index scan. Cached per request.
 */
export const getHabitsData = cache(
  async (userId: string, today: IsoDate): Promise<HabitsData> => {
    const supabase = await createClient();
    const from = addDays(today, -HISTORY_DAYS);

    const [habitsResult, recentLogs, lastSlips] = await Promise.all([
      supabase
        .from("habits")
        .select(HABIT_COLUMNS)
        .eq("user_id", userId)
        .is("archived_at", null)
        .order("created_at", { ascending: true }),
      fetchLogsBetween(supabase, userId, from, today),
      // One row per habit, so it never grows with history.
      supabase.rpc("latest_habit_slips", { p_today: today }),
    ]);

    if (habitsResult.error || recentLogs.error || lastSlips.error) {
      throw new Error("Could not load habits.");
    }

    return {
      habits: z.array(habitRowSchema).parse(habitsResult.data).map(toHabit),
      logs: z.array(logRowSchema).parse(recentLogs.data).map(toLog),
      lastSlips: new Map(
        z
          .array(lastSlipRowSchema)
          .parse(lastSlips.data)
          .map((row) => [row.habit_id, row.date]),
      ),
    };
  },
);

/** One active habit for the edit screen, or null if it isn't the caller's. */
export async function getHabit(
  userId: string,
  habitId: string,
): Promise<Habit | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("habits")
    .select(HABIT_COLUMNS)
    .eq("user_id", userId)
    .eq("id", habitId)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw new Error("Could not load the habit.");
  return data ? toHabit(habitRowSchema.parse(data)) : null;
}

const slipRowSchema = z.object({ date: z.string() });

export type HabitDetailData = {
  /** The one habit and its own logs, shaped like the list's data. */
  data: HabitsData;
  /** Every slip (avoid habits), newest first, for the longest clean run. */
  slipDates: IsoDate[];
};

/**
 * One active habit with its logs from the last HISTORY_DAYS days (at most ~400 rows, one
 * page) and its slips, or null if it isn't the caller's.
 */
export async function getHabitDetailData(
  userId: string,
  habitId: string,
  today: IsoDate,
): Promise<HabitDetailData | null> {
  const supabase = await createClient();
  const [habit, logs, slips] = await Promise.all([
    getHabit(userId, habitId),
    supabase
      .from("habit_logs")
      .select(LOG_COLUMNS)
      .eq("user_id", userId)
      .eq("habit_id", habitId)
      .gte("date", addDays(today, -HISTORY_DAYS))
      .lte("date", today)
      .order("date", { ascending: false })
      .range(0, PAGE_SIZE - 1),
    // One page of slips covers years; past 1000 slips the longest run could overstate.
    supabase
      .from("habit_logs")
      .select("date")
      .eq("user_id", userId)
      .eq("habit_id", habitId)
      .eq("slip", true)
      .order("date", { ascending: false })
      .range(0, PAGE_SIZE - 1),
  ]);
  if (logs.error || slips.error) throw new Error("Could not load the habit.");
  if (!habit) return null;

  const slipDates = z
    .array(slipRowSchema)
    .parse(slips.data)
    .map((row) => row.date);
  return {
    data: {
      habits: [habit],
      logs: z.array(logRowSchema).parse(logs.data).map(toLog),
      lastSlips: new Map(slipDates[0] ? [[habit.id, slipDates[0]]] : []),
    },
    slipDates,
  };
}
