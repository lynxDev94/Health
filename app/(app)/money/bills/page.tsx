import { ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { ColorDot } from "@/components/money/pill";
import { requireAppUser } from "@/lib/auth/session";
import { formatEurosRounded } from "@/lib/money/amount";
import { getMoneyBills } from "@/lib/money/bill-queries";
import { formatShortDate } from "@/lib/money/format";
import { getMoneyCategories } from "@/lib/money/queries";
import { billScheduleLabel } from "@/lib/rules/money/bills";

export const metadata: Metadata = { title: "Bills · Money" };

/** Bills: each one keeps a "Pay <name>" task in Life; ticking it logs the expense. */
export default async function BillsPage() {
  const user = await requireAppUser();
  const [bills, categories] = await Promise.all([
    getMoneyBills(user.id),
    getMoneyCategories(user.id),
  ]);
  const colors = new Map(categories.map((category) => [category.id, category]));

  return (
    <MoneyColumn>
      <FlowHeader title="Bills" />
      {bills.length === 0 ? (
        <p className="rounded-[18px] bg-surface p-4 text-sm text-muted-foreground">
          Add the bills you pay every month or year. Each one gets a task in
          Life; ticking it asks how much and logs the expense.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-[18px] bg-surface">
          {bills.map((bill) => {
            const category = colors.get(bill.categoryId);
            return (
              <li key={bill.id}>
                <Link
                  href={`/money/bills/${bill.id}`}
                  className="flex min-h-16 items-center gap-3 px-4 py-3"
                >
                  {category ? (
                    <ColorDot color={category.color} size={10} />
                  ) : null}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{bill.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {[
                        billScheduleLabel(bill.dueDay, bill.repeat),
                        bill.taskDue
                          ? `next ${formatShortDate(bill.taskDue)}`
                          : "no task in Life",
                        bill.usualAmountCents === null
                          ? null
                          : `~${formatEurosRounded(bill.usualAmountCents)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronRight
                    size={18}
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Link
        href="/money/bills/new"
        className="flex h-13 items-center justify-center gap-2 rounded-button border border-track font-semibold"
      >
        <Plus size={18} aria-hidden="true" />
        New bill
      </Link>
    </MoneyColumn>
  );
}
