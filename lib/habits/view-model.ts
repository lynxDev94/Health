import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import {
  type AmountProgress,
  amountProgress,
} from "@/lib/rules/habits/amount-progress";
import { avoidStreak } from "@/lib/rules/habits/avoid-streak";
import { bestDailyStreak, dailyStreak } from "@/lib/rules/habits/daily-streak";
import { type HeatmapDay, heatmapDays } from "@/lib/rules/habits/heatmap";
import { indexLogs, type LogIndex, logOn } from "@/lib/rules/habits/log-index";
import {
  type ChallengeProgress,
  challengeProgress,
  type NextMilestone,
  nextMilestone,
} from "@/lib/rules/habits/milestones";
import { isDoneOn, isScheduledOn } from "@/lib/rules/habits/schedule";
import {
  isDoneToday,
  type TodaySummary,
  todaySummary,
  weekDoneCount,
} from "@/lib/rules/habits/today-status";
import { weeklyStreak } from "@/lib/rules/weekly-streak";

import type { HabitsData } from "./queries";
import type { Habit } from "./types";

export type WeekCell = "done" | "today" | "open" | "off";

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
  /** Monday-first, 7 cells for the current week. */
  weekCells: WeekCell[];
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
  const base = {
    habit,
    doneToday: isDoneToday(habit, logs, today),
    slipToday: todayLog?.slip ?? false,
    amount:
      habit.type === "amount" && habit.target
        ? amountProgress({ value: todayLog?.value ?? 0, target: habit.target })
        : null,
    weekCells: weekCells(habit, logs, today),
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

  const doneDates = data.logs
    .filter((l) => l.habitId === habit.id && isDoneOn(habit, l))
    .map((l) => l.date);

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

  const streakInput = {
    doneDates,
    today,
    startDate: habit.startDate,
    weekdays:
      habit.frequency === "set_days" ? (habit.days ?? undefined) : undefined,
  };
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

function weekCells(habit: Habit, logs: LogIndex, today: IsoDate): WeekCell[] {
  const monday = startOfIsoWeek(today);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    if (date > today) return "open";
    if (!isScheduledOn(habit, date)) return "off";
    if (isDoneOn(habit, logOn(logs, habit.id, date))) return "done";
    return date === today ? "today" : "open";
  });
}

function lastSlipDates(lastSlip: IsoDate | undefined): IsoDate[] {
  return lastSlip ? [lastSlip] : [];
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
