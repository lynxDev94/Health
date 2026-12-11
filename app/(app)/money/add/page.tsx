import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { TransactionForm } from "@/components/money/transaction-form";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { buildNoteMemory } from "@/lib/money/note-memory";
import {
  getMoneyCategories,
  getMoneySettings,
  getRecentNotedExpenses,
} from "@/lib/money/queries";

export const metadata: Metadata = { title: "Add expense · Money" };

/** Add expense (23a): the + in Money's bottom bar. */
export default async function AddExpensePage() {
  const user = await requireAppUser();
  const [settings, categories, noted] = await Promise.all([
    getMoneySettings(user.id),
    getMoneyCategories(user.id),
    getRecentNotedExpenses(user.id),
  ]);
  if (!settings) redirect("/money/setup");
  const memory = buildNoteMemory(
    noted,
    new Set(categories.map((category) => category.id)),
  );
  const today = userToday(user);
  return (
    <MoneyColumn>
      <FlowHeader title="Add expense" />
      <TransactionForm
        // A new day (the app left open overnight) starts the form on the new today.
        key={today}
        categories={categories}
        noteMemory={memory}
        today={today}
        doneHref="/money"
      />
    </MoneyColumn>
  );
}
