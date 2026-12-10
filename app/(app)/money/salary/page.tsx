import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { SalaryForm } from "@/components/money/salary-form";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getMoneyOverview } from "@/lib/money/overview";

export const metadata: Metadata = { title: "Salary arrived · Money" };

/** Salary arrived (23b): starts a new period. */
export default async function SalaryPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  const overview = await getMoneyOverview(user.id, today);
  if (!overview) redirect("/money/setup");
  const last = overview.periods.at(-1);
  return (
    <MoneyColumn>
      <FlowHeader title="Salary arrived" />
      <SalaryForm
        lastSalaryCents={
          last?.salaryCents ?? overview.settings.usualSalaryCents
        }
        firstTime={last === undefined}
        usualSavingsCents={overview.settings.usualSavingsCents}
        previousLeftCents={overview.current?.left ?? null}
        today={today}
      />
    </MoneyColumn>
  );
}
