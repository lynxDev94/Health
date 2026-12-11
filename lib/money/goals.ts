import type { IsoDate } from "@/lib/dates/iso-date";

import { MAX_AMOUNT_CENTS, parseAmountCents } from "./amount";
import type { CategoryColor } from "./categories";

/** Goals and accounts: names up to 40 characters (the database checks the same). */
export const GOAL_NAME_MAX = 40;
export const ACCOUNT_NAME_MAX = 40;
export const MAX_GOALS = 20;
export const MAX_ACCOUNTS = 20;

export type MoneyGoalEntry = {
  id: string;
  amountCents: number;
  occurredOn: IsoDate;
  /** set when a payday's split put it in */
  periodId: string | null;
};

export type MoneyGoal = {
  id: string;
  name: string;
  targetCents: number;
  /** the month's first day; null = no date */
  targetMonth: IsoDate | null;
  color: CategoryColor;
  onPayday: boolean;
  createdOn: IsoDate;
  entries: MoneyGoalEntry[];
};

export type MoneyAccount = {
  id: string;
  name: string;
  /** newest first */
  balances: { balanceCents: number; asOf: IsoDate }[];
};

/**
 * A balance as typed: "1200", "-350.20" (a card or a loan), "0". Null when it isn't one
 * or is above €1,000,000 either way.
 */
export function parseBalanceCents(text: string): number | null {
  const cleaned = text.replace(/[\s€]/g, "");
  const negative = /^[-−]/.test(cleaned);
  const rest = negative ? cleaned.slice(1) : cleaned;
  if (/^0+(?:[.,]0{0,2})?$/.test(rest)) return 0;
  const cents = parseAmountCents(rest);
  if (cents === null || cents > MAX_AMOUNT_CENTS) return null;
  return negative ? -cents : cents;
}

// en-US: three-letter months ("Sep"; en-GB writes "Sept").
const monthYear = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  year: "numeric",
});
const monthOnly = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
});

/** "Sep 2027" */
export function formatMonthYear(month: IsoDate): string {
  return monthYear.format(new Date(`${month}T00:00:00Z`));
}

/** "Sep" */
export function formatGoalMonth(month: IsoDate): string {
  return monthOnly.format(new Date(`${month}T00:00:00Z`));
}
