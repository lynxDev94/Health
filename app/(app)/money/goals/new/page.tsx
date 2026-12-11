import type { Metadata } from "next";

import { GoalForm } from "@/components/money/goal-form";
import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { firstFreeColor } from "@/lib/money/categories";
import { getMoneyGoals } from "@/lib/money/goal-queries";

export const metadata: Metadata = { title: "New goal · Money" };

/** New goal (24d). */
export default async function NewGoalPage() {
  const user = await requireAppUser();
  const goals = await getMoneyGoals(user.id);
  return (
    <MoneyColumn>
      <FlowHeader title="New goal" closeHref="/money/goals" />
      <GoalForm
        today={userToday(user)}
        initial={{
          name: "",
          target: "",
          targetMonth: "",
          color: firstFreeColor(goals),
          onPayday: true,
        }}
      />
    </MoneyColumn>
  );
}
