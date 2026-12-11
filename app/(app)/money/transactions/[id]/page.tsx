import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { TransactionForm } from "@/components/money/transaction-form";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { amountInputValue } from "@/lib/money/amount";
import { getBillName } from "@/lib/money/bill-queries";
import { buildNoteMemory } from "@/lib/money/note-memory";
import {
  getMoneyCategories,
  getMoneyTransaction,
  getRecentNotedExpenses,
} from "@/lib/money/queries";

export const metadata: Metadata = { title: "Edit · Money" };

/** A History row, in the same form as Add (23a). */
export default async function EditTransactionPage({
  params,
}: PageProps<"/money/transactions/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireAppUser();
  const [transaction, categories, noted] = await Promise.all([
    getMoneyTransaction(user.id, id),
    getMoneyCategories(user.id),
    getRecentNotedExpenses(user.id),
  ]);
  if (!transaction) notFound();
  const billName = transaction.billId
    ? ((await getBillName(user.id, transaction.billId).catch(() => null)) ??
      "a bill")
    : null;
  const memory = buildNoteMemory(
    noted,
    new Set(categories.map((category) => category.id)),
  );
  return (
    <MoneyColumn>
      <FlowHeader
        title={transaction.kind === "income" ? "Edit income" : "Edit expense"}
        closeHref="/money/history"
      />
      <TransactionForm
        categories={categories}
        noteMemory={memory}
        today={userToday(user)}
        existing={{
          id: transaction.id,
          kind: transaction.kind,
          amount: amountInputValue(transaction.amountCents),
          categoryId: transaction.categoryId,
          note: transaction.note ?? "",
          occurredOn: transaction.occurredOn,
          billName,
        }}
        doneHref="/money/history"
      />
    </MoneyColumn>
  );
}
