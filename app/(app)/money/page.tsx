import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";

import { BillsCard } from "@/components/money/bills-card";
import { CategoryTile } from "@/components/money/category-tile";
import {
  HomeGoalsCard,
  NetWorthCard,
} from "@/components/money/home-goal-cards";
import {
  MoneyColumn,
  MoneyHeader,
  MoneyLabel,
} from "@/components/money/money-header";
import { SavedToast } from "@/components/money/saved-toast";
import { SetLimitsCard } from "@/components/money/set-limits-card";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import {
  formatEuros,
  formatEurosRounded,
  formatLeft,
} from "@/lib/money/amount";
import { getBillPayments, getMoneyBills } from "@/lib/money/bill-queries";
import { formatShortDate } from "@/lib/money/format";
import { getMoneyAccounts, getMoneyGoals } from "@/lib/money/goal-queries";
import { accountsNetWorth, withProgress } from "@/lib/money/goal-view";
import { type CurrentPeriod, getMoneyOverview } from "@/lib/money/overview";
import { getMoneyTransaction } from "@/lib/money/queries";
import { billsThisPeriod } from "@/lib/rules/money/bills";
import { salaryDue, showSetLimitsCard } from "@/lib/rules/money/budget";

export const metadata: Metadata = { title: "Home · Money" };

/** Money's start screen (22a top part, 22b): what's left this period, by category. */
export default async function MoneyHomePage({
  searchParams,
}: PageProps<"/money">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const { saved } = await searchParams;
  const savedId = z.uuid().safeParse(saved);
  const [overview, savedTransaction, bills, payments, goals, accounts] =
    await Promise.all([
      getMoneyOverview(user.id, today),
      savedId.success ? getMoneyTransaction(user.id, savedId.data) : null,
      getMoneyBills(user.id),
      getBillPayments(user.id, today),
      getMoneyGoals(user.id),
      getMoneyAccounts(user.id),
    ]);
  if (!overview) redirect("/money/setup");
  const { current, categories, usual, settings } = overview;
  const savedCategory = categories.find(
    (category) => category.id === savedTransaction?.categoryId,
  );

  return (
    <>
      <MoneyHeader user={user} />
      {savedTransaction ? (
        <SavedToast
          id={savedTransaction.id}
          label={`${formatEuros(savedTransaction.amountCents)} · ${savedCategory?.name ?? "Income"}`}
        />
      ) : null}
      <MoneyColumn>
        {current === null ? (
          <FirstSalaryCard />
        ) : (
          <>
            {salaryDue(today, current.payday) ? (
              <SalaryBanner payday={current.payday} />
            ) : null}
            <PeriodSummary current={current} />
          </>
        )}
        {showSetLimitsCard({
          finishedPeriods: overview.finishedPeriods,
          anyWithoutLimit: categories.some((c) => c.limitCents === null),
          hiddenUntil: settings.limitsPromptHiddenUntil,
          today,
        }) ? (
          <SetLimitsCard finishedPeriods={overview.finishedPeriods} />
        ) : null}
        <section
          aria-labelledby="money-categories"
          className="flex flex-col gap-2.5"
        >
          <div className="mt-1.5 flex items-center justify-between">
            <MoneyLabel id="money-categories">Categories</MoneyLabel>
            <Link
              href="/money/categories"
              className="flex h-11 items-center text-[13px] font-semibold text-primary-text"
            >
              Edit limits
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
            {categories.map((category) => (
              <CategoryTile
                key={category.id}
                category={category}
                spentCents={current?.spentByCategory.get(category.id) ?? 0}
                usualCents={usual?.get(category.id) ?? null}
              />
            ))}
          </div>
        </section>
        {current ? (
          <BillsCard
            rows={billsThisPeriod({
              bills,
              payments,
              periodStart: current.period.startDate,
              payday: current.payday,
              today,
            })}
            cycles={new Map(bills.map((bill) => [bill.id, bill.nextDue]))}
            hasBills={bills.length > 0}
            today={today}
          />
        ) : null}
        <HomeGoalsCard goals={withProgress(goals, today)} />
        <NetWorthCard
          hasAccounts={accounts.length > 0}
          worth={accountsNetWorth(accounts, today)}
        />
      </MoneyColumn>
    </>
  );
}

function PeriodSummary({ current }: { current: CurrentPeriod }) {
  const { period, planned, spent, left, safePerDay, daysToPayday } = current;
  const over = left < 0;
  const percent =
    planned > 0 ? Math.min(100, Math.round((spent / planned) * 100)) : 100;
  return (
    <>
      <div className="flex justify-between text-[13px] text-muted-foreground">
        <span>Period {formatShortDate(period.startDate)} → next salary</span>
        <span>Day {current.day}</span>
      </div>
      <h1
        className={
          over
            ? "font-display text-[64px] leading-[0.9] font-extrabold text-primary-text"
            : "font-display text-[64px] leading-[0.9] font-extrabold"
        }
      >
        {formatLeft(left)}
        <span
          className={
            over
              ? "text-[26px] font-bold"
              : "text-[26px] font-bold text-muted-foreground"
          }
        >
          {over ? " OVER" : " LEFT"}
        </span>
      </h1>
      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[13px]">
          <span className="text-muted-foreground">Spent</span>
          <span className="font-semibold">
            {formatEurosRounded(spent)} / {formatEurosRounded(planned)} planned
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Spent of planned"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 rounded-full bg-track"
        >
          <div
            className={
              over
                ? "h-full rounded-full bg-primary"
                : "h-full rounded-full bg-foreground"
            }
            style={{ width: `${percent}%` }}
          />
        </div>
        <span className="text-xs text-muted-foreground">
          Planned = salary {formatEurosRounded(period.salaryCents)} − savings{" "}
          {formatEurosRounded(period.savingsCents)}
        </span>
      </div>
      {safePerDay !== null ? (
        <div className="flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-3">
          <span className="font-display text-[30px] font-extrabold text-primary-text">
            ~{formatEurosRounded(safePerDay)}
          </span>
          <span className="text-sm leading-snug text-foreground-soft">
            a day is safe to spend until a typical payday (~{daysToPayday}{" "}
            {daysToPayday === 1 ? "day" : "days"})
          </span>
        </div>
      ) : null}
    </>
  );
}

/** From the expected payday until the new period is logged. */
function SalaryBanner({ payday }: { payday: string }) {
  return (
    <Link
      href="/money/salary"
      className="flex min-h-15 items-center gap-3 rounded-[18px] border border-primary bg-surface px-4 py-3"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">Salary arrived?</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          Expected around {formatShortDate(payday)}. Log it to start the new
          period.
        </span>
      </span>
      <ChevronRight
        size={18}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground"
      />
    </Link>
  );
}

function FirstSalaryCard() {
  return (
    <div className="flex flex-col gap-3 rounded-[20px] bg-surface p-4">
      <h1 className="font-display text-[34px] leading-none font-extrabold uppercase">
        No period yet
      </h1>
      <p className="text-sm text-muted-foreground">
        A period starts the day your salary arrives. Log it to see what you can
        spend until the next one.
      </p>
      <Link
        href="/money/salary"
        className="flex h-13 items-center justify-center rounded-button bg-primary font-display text-[20px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase"
      >
        Log salary
      </Link>
    </div>
  );
}
