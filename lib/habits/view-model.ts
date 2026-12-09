import type { IsoDate } from "@/lib/dates/iso-date";
import {
  type AmountProgress,
  amountProgress,
} from "@/lib/rules/habits/amount-progress";
import { avoidStreak, bestAvoidStreak } from "@/lib/rules/habits/avoid-streak";
import { bestDailyStreak, dailyStreak } from "@/lib/rules/habits/daily-streak";
import { type HeatmapDay, heatmapDays } from "@/lib/rules/habits/heatmap";
import {
  canEditHabitDay,
  type HabitDay,
  type HabitDayState,
  habitDays,
  isMarkedDay,
  markedDayState,
} from "@/lib/rules/habits/day-states";
import { indexLogs, type LogIndex, logOn } from "@/lib/rules/habits/log-index";
import {
  type ChallengeProgress,
  challengeProgress,
  type NextMilestone,
  nextMilestone,
} from "@/lib/rules/habits/milestones";
import { isDoneOn } from "@/lib/rules/habits/schedule";
import {
  isDoneToday,
  type TodaySummary,
  todaySummary,
  weekDoneCount,
} from "@/lib/rules/habits/today-status";
import { bestWeeklyStreak, weeklyStreak } from "@/lib/rules/weekly-streak";

import type { HabitsData } from "./queries";
import type { Habit } from "./types";

/**
 * A day in a habit's grid. `toggled` is the state a tap leads to, or null when the day
 * can't be changed (older than 7 days, not started, an amount habit).
 */
export type HabitDayCell = HabitDay & { toggled: HabitDayState | null };

export type HabitView = {
  habit: Habit;
  doneToday: boolean;
  slipToday: boolean;
  /** Secondary line under the name, e.g. "6-day streak · best 12". */
  detail: string;
  /** Highlight the detail with the accent (an active streak). */
  onStreak: boolean;
  amount: AmountProgress | null;
  week: { done: number; target: number } | null;
  avoid: {
    days: number;
    milestone: NextMilestone;
    challenge: ChallengeProgress | null;
  } | null;
  /** Monday-first, the last 5 ISO weeks (35 cells) ending with this one. */
  days: HabitDayCell[];
  /** Monday-first, 7 cells for the current week (the end of `days`). */
  weekCells: HabitDayCell[];
};

export type HabitsView = {
  today: IsoDate;
  summary: TodaySummary;
  avoidHero: HabitView | null;
  daily: HabitView[];
  weekly: HabitView[];
  all: HabitView[];
  heatmap: HeatmapDay[];
  isEmpty: boolean;
};

const WEEKDAY_SHORT = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

export function buildHabitsView(data: HabitsData, today: IsoDate): HabitsView {
  const logs = indexLogs(data.logs);
  const all = data.habits.map((habit) =>
    buildHabitView(habit, logs, data, today),
  );
  const avoids = all.filter((v) => v.habit.type === "avoid");
  const avoidHero = avoids[0] ?? null;

  return {
    today,
    summary: todaySummary(data.habits, logs, today),
    avoidHero,
    daily: all.filter(
      (v) => v !== avoidHero && v.habit.frequency !== "per_week",
    ),
    weekly: all.filter((v) => v.habit.frequency === "per_week"),
    all,
    heatmap: heatmapDays(data.habits, logs, today),
    isEmpty: all.length === 0,
  };
}

function buildHabitView(
  habit: Habit,
  logs: LogIndex,
  data: HabitsData,
  today: IsoDate,
): HabitView {
  const todayLog = logOn(logs, habit.id, today);
  const grid = habitDays(habit, logs, today).map((day) => ({
    ...day,
    toggled: canEditHabitDay(habit, day.date, today)
      ? markedDayState(
          habit,
          day.date,
          today,
          !isMarkedDay(habit.type, day.state),
        )
      : null,
  }));
  const base = {
    habit,
    doneToday: isDoneToday(habit, logs, today),
    slipToday: todayLog?.slip ?? false,
    amount:
      habit.type === "amount" && habit.target
        ? amountProgress({ value: todayLog?.value ?? 0, target: habit.target })
        : null,
    days: grid,
    weekCells: grid.slice(-7),
  };

  if (habit.type === "avoid") {
    const days = avoidStreak({
      startDate: habit.startDate,
      slipDates: lastSlipDates(data.lastSlips.get(habit.id)),
      today,
    });
    const challenge = habit.challengeDays
      ? challengeProgress({
          daysCompleted: days,
          challengeDays: habit.challengeDays,
        })
      : null;
    return {
      ...base,
      detail: withChallenge(`${plural(days, "day")} clean`, challenge),
      onStreak: days > 0,
      week: null,
      avoid: {
        days,
        milestone: nextMilestone({ days, challengeDays: habit.challengeDays }),
        challenge,
      },
    };
  }

  const doneDates = doneDatesOf(habit, data);

  if (habit.frequency === "per_week") {
    const target = habit.perWeekTarget ?? 1;
    const done = weekDoneCount(habit, logs, today);
    const streak = weeklyStreak({
      completedDates: doneDates,
      targetPerWeek: target,
      today,
    });
    return {
      ...base,
      detail: `${target}× per week · ${done} done${streak > 1 ? ` · ${streak}-week streak` : ""}`,
      onStreak: false,
      week: { done, target },
      avoid: null,
    };
  }

  const streakInput = dailyStreakInput(habit, doneDates, today);
  const streak = dailyStreak(streakInput);
  const best = bestDailyStreak(streakInput);
  const challenge = habit.challengeDays
    ? challengeProgress({
        daysCompleted: streak,
        challengeDays: habit.challengeDays,
      })
    : null;

  return {
    ...base,
    detail: withChallenge(streakDetail(habit, streak, best), challenge),
    onStreak: streak > 0,
    week: null,
    avoid: null,
  };
}

export type HabitDetail = { view: HabitView; streak: HabitStreak };

/** One habit's detail page: its grid plus current and longest streak, or null if missing. */
export function buildHabitDetail(
  data: HabitsData,
  habitId: string,
  today: IsoDate,
  slipDates: readonly IsoDate[],
): HabitDetail | null {
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit) return null;
  return {
    view: buildHabitView(habit, indexLogs(data.logs), data, today),
    streak: habitStreak(habit, data, today, slipDates),
  };
}

export type HabitStreak = {
  current: number;
  best: number;
  unit: "day" | "week";
};

/**
 * Current and longest streak for one habit's detail page. Avoid habits need every slip
 * (`slipDates`), however old; the others use the loaded log window.
 */
export function habitStreak(
  habit: Habit,
  data: HabitsData,
  today: IsoDate,
  slipDates: readonly IsoDate[],
): HabitStreak {
  if (habit.type === "avoid") {
    const input = {
      startDate: habit.startDate,
      slipDates: [...slipDates],
      today,
    };
    return {
      current: avoidStreak(input),
      best: bestAvoidStreak(input),
      unit: "day",
    };
  }
  const doneDates = doneDatesOf(habit, data);
  if (habit.frequency === "per_week") {
    const input = {
      completedDates: doneDates,
      targetPerWeek: habit.perWeekTarget ?? 1,
      today,
    };
    return {
      current: weeklyStreak(input),
      best: bestWeeklyStreak(input),
      unit: "week",
    };
  }
  const input = dailyStreakInput(habit, doneDates, today);
  return {
    current: dailyStreak(input),
    best: bestDailyStreak(input),
    unit: "day",
  };
}

function doneDatesOf(habit: Habit, data: HabitsData): IsoDate[] {
  return data.logs
    .filter((l) => l.habitId === habit.id && isDoneOn(habit, l))
    .map((l) => l.date);
}

function dailyStreakInput(habit: Habit, doneDates: IsoDate[], today: IsoDate) {
  return {
    doneDates,
    today,
    startDate: habit.startDate,
    weekdays:
      habit.frequency === "set_days" ? (habit.days ?? undefined) : undefined,
  };
}

function streakDetail(habit: Habit, streak: number, best: number): string {
  if (streak > 0) {
    return best > streak
      ? `${streak}-day streak · best ${best}`
      : `${streak}-day streak`;
  }
  if (best > 0) return `Best ${plural(best, "day")}`;
  return scheduleLabel(habit);
}

export function scheduleLabel(habit: Habit): string {
  if (habit.frequency === "set_days") {
    return (habit.days ?? []).map((d) => WEEKDAY_SHORT[d - 1]).join(" · ");
  }
  if (habit.frequency === "per_week")
    return `${habit.perWeekTarget ?? 1}× per week`;
  return "Every day";
}

function withChallenge(
  detail: string,
  challenge: ChallengeProgress | null,
): string {
  if (!challenge) return detail;
  return challenge.complete
    ? `${detail} · ${challenge.total}-day challenge done`
    : `${detail} · day ${challenge.day} of ${challenge.total}`;
}

function lastSlipDates(lastSlip: IsoDate | undefined): IsoDate[] {
  return lastSlip ? [lastSlip] : [];
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
