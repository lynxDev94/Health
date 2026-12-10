import "server-only";

import { cache } from "react";

import type { IsoDate } from "@/lib/dates/iso-date";
import {
  currentPeriodIndex,
  dayOfPeriod,
  daysUntilPayday,
  expectedPayday,
  finishedPeriodCount,
  leftCents,
  periodEnd,
  plannedCents,
  safePerDayCents,
  spentBetween,
  spentByCategory,
  USUAL_PERIODS,
  usualByCategory,
} from "@/lib/rules/money/budget";

import type { MoneyCategory } from "./categories";
import {
  getExpensesSince,
  getMoneyCategories,
  getMoneyPeriods,
  getMoneySettings,
  type MoneyPeriod,
  type MoneySettings,
} from "./queries";

export type CurrentPeriod = {
  period: MoneyPeriod;
  /** the period before, if any */
  previous: MoneyPeriod | null;
  planned: number;
  spent: number;
  left: number;
  day: number;
  payday: IsoDate;
  daysToPayday: number;
  /** null when nothing is left */
  safePerDay: number | null;
  spentByCategory: Map<string, number>;
};

export type MoneyOverview = {
  settings: MoneySettings;
  periods: MoneyPeriod[];
  categories: MoneyCategory[];
  /** null before the first salary is logged */
  current: CurrentPeriod | null;
  /** the next expected payday (with or without a period) */
  payday: IsoDate;
  finishedPeriods: number;
  /** average per category over the last 3 finished periods; null before then */
  usual: Map<string, number> | null;
};

/**
 * Everything Home (and the space menu) shows, computed by lib/rules/money from the
 * user's settings, periods, categories and the expenses of the last few periods.
 * Null until first-time setup is done.
 */
export const getMoneyOverview = cache(
  async (userId: string, today: IsoDate): Promise<MoneyOverview | null> => {
    const [settings, periods, categories] = await Promise.all([
      getMoneySettings(userId),
      getMoneyPeriods(userId),
      getMoneyCategories(userId),
    ]);
    if (!settings) return null;

    const index = currentPeriodIndex(periods, today);
    const payday = expectedPayday(
      periods.slice(0, index + 1).map((p) => p.startDate),
      settings.paydayDay,
      today,
    );
    // The current period and the three before it ("usual" amounts).
    const firstNeeded = periods[Math.max(0, index - USUAL_PERIODS)];
    const expenses = firstNeeded
      ? await getExpensesSince(userId, firstNeeded.startDate)
      : [];
    const known = periods.slice(0, index + 1);

    let current: CurrentPeriod | null = null;
    const period = periods[index];
    if (period) {
      const end = periodEnd(periods, index);
      const planned = plannedCents(period);
      const spent = spentBetween(expenses, period.startDate, end);
      const left = leftCents(planned, spent);
      current = {
        period,
        previous: periods[index - 1] ?? null,
        planned,
        spent,
        left,
        day: dayOfPeriod(period.startDate, today),
        payday,
        daysToPayday: daysUntilPayday(today, payday),
        safePerDay: safePerDayCents(left, today, payday),
        spentByCategory: spentByCategory(expenses, period.startDate, end),
      };
    }

    return {
      settings,
      periods,
      categories,
      current,
      payday,
      finishedPeriods: finishedPeriodCount(known),
      usual: usualByCategory(
        known,
        expenses,
        categories.map((category) => category.id),
      ),
    };
  },
);
