import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LimitsForm } from "@/components/money/limits-form";
import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getMoneyOverview } from "@/lib/money/overview";
import {
  plannedCents,
  suggestedLimitCents,
  USUAL_PERIODS,
} from "@/lib/rules/money/budget";

export const metadata: Metadata = { title: "Set limits · Money" };

/**
 * Set limits (23c): per category what's usual (the last 3 finished periods) and a
 * suggested limit (+5 %, up to the next €10). A category that already has a limit keeps
 * it; Other and categories without spending start unticked.
 */
export default async function LimitsPage() {
  const user = await requireAppUser();
  const overview = await getMoneyOverview(user.id, userToday(user));
  if (!overview) redirect("/money/setup");
  const { usual, categories, current, settings } = overview;

  return (
    <MoneyColumn>
      <FlowHeader title="Set limits" closeHref="/money/categories" />
      {usual === null ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Suggestions come after {USUAL_PERIODS} paydays of history (
            {overview.finishedPeriods} so far). You can set a limit on any
            category yourself meanwhile.
          </p>
          <Link
            href="/money/categories"
            className="flex h-12 items-center justify-center rounded-button bg-muted font-semibold"
          >
            Categories
          </Link>
        </div>
      ) : (
        <>
          <p className="text-[13px] leading-snug text-muted-foreground">
            Suggested from your last {USUAL_PERIODS} periods, rounded up a
            little. Untick anything you don&apos;t want to limit.
          </p>
          <LimitsForm
            plannedCents={
              current?.planned ??
              plannedCents({
                salaryCents: settings.usualSalaryCents,
                savingsCents: settings.usualSavingsCents,
              })
            }
            rows={categories.map((category) => {
              const usualCents = usual.get(category.id) ?? 0;
              return {
                category,
                usualCents,
                startCents:
                  category.limitCents ?? suggestedLimitCents(usualCents),
                on:
                  category.limitCents !== null ||
                  (usualCents > 0 && !category.isOther),
              };
            })}
          />
        </>
      )}
    </MoneyColumn>
  );
}
