import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { BillForm } from "@/components/money/bill-form";
import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { amountInputValue } from "@/lib/money/amount";
import { getMoneyBill } from "@/lib/money/bill-queries";
import { getMoneyCategories } from "@/lib/money/queries";

export const metadata: Metadata = { title: "Edit bill · Money" };

export default async function EditBillPage({
  params,
}: PageProps<"/money/bills/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireAppUser();
  const [bill, categories] = await Promise.all([
    getMoneyBill(user.id, id),
    getMoneyCategories(user.id),
  ]);
  if (!bill) notFound();

  return (
    <MoneyColumn>
      <FlowHeader title="Edit bill" closeHref="/money/bills" />
      <BillForm
        billId={bill.id}
        categories={categories}
        today={userToday(user)}
        initial={{
          name: bill.name,
          categoryId: bill.categoryId,
          dueDay: bill.dueDay,
          nextDue: bill.nextDue,
          repeat: bill.repeat,
          amountVaries: bill.amountVaries,
          usualAmount:
            bill.usualAmountCents === null
              ? ""
              : amountInputValue(bill.usualAmountCents),
        }}
        doneHref="/money/bills"
      />
    </MoneyColumn>
  );
}
