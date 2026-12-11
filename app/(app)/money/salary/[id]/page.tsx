import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { SalaryForm } from "@/components/money/salary-form";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getMoneyGoals } from "@/lib/money/goal-queries";
import { editPaydaySplit } from "@/lib/money/goal-view";
import { getMoneyPeriods, getMoneySettings } from "@/lib/money/queries";
import { salaryDateBounds } from "@/lib/rules/money/budget";

export const metadata: Metadata = { title: "Edit salary · Money" };

/** A salary row in History, in the Salary arrived form (23b): edit or delete it. */
export default async function EditSalaryPage({
  params,
}: PageProps<"/money/salary/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireAppUser();
  const today = userToday(user);
  const [settings, periods, goals] = await Promise.all([
    getMoneySettings(user.id),
    getMoneyPeriods(user.id),
    getMoneyGoals(user.id),
  ]);
  if (!settings) redirect("/money/setup");
  const index = periods.findIndex((period) => period.id === id);
  const period = periods[index];
  if (!period) notFound();
  const bounds = salaryDateBounds(periods, index, today);
  return (
    <MoneyColumn>
      <FlowHeader title="Edit salary" closeHref="/money/history" />
      <SalaryForm
        lastSalaryCents={period.salaryCents}
        firstTime={false}
        usualSavingsCents={settings.usualSavingsCents}
        previousLeftCents={null}
        today={today}
        goals={editPaydaySplit(goals, period.id, today)}
        existing={{
          periodId: period.id,
          savingsCents: period.savingsCents,
          startDate: period.startDate,
          minDate: bounds.min,
          maxDate: bounds.max,
        }}
      />
    </MoneyColumn>
  );
}
