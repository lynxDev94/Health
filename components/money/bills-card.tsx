import { Check } from "lucide-react";
import Link from "next/link";

import type { IsoDate } from "@/lib/dates/iso-date";
import { formatEuros, formatEurosRounded } from "@/lib/money/amount";
import { formatShortDate } from "@/lib/money/format";
import type { BillRow } from "@/lib/rules/money/bills";

import { PayBillButton } from "./bill-pay";
import { MoneyLabel } from "./money-header";

/** Home's "Bills this period" (22a): paid with the amount, then due with an estimate. */
export function BillsCard({
  rows,
  cycles,
  hasBills,
  today,
}: {
  rows: readonly BillRow[];
  /** each bill's next due day: the cycle Pay pays */
  cycles: ReadonlyMap<string, IsoDate>;
  hasBills: boolean;
  today: IsoDate;
}) {
  return (
    <section aria-labelledby="money-bills" className="flex flex-col gap-2.5">
      <div className="mt-1.5 flex items-center justify-between">
        <MoneyLabel id="money-bills">Bills this period</MoneyLabel>
        <Link
          href="/money/bills"
          className="flex h-11 items-center text-[13px] font-semibold text-primary-text"
        >
          Bills
        </Link>
      </div>
      {rows.length === 0 ? (
        <Link
          href={hasBills ? "/money/bills" : "/money/bills/new"}
          className="rounded-[18px] bg-surface px-4 py-3.5 text-sm text-muted-foreground"
        >
          {hasBills
            ? "Nothing due before payday."
            : "Add a bill: it gets a task in Life, and ticking it logs what you paid."}
        </Link>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-[18px] bg-surface">
          {rows.map((row) => (
            <li
              key={`${row.kind}:${row.billId}`}
              className="flex min-h-14 items-center gap-3 px-4 py-2"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold">
                  {row.name}
                </span>
                {row.kind === "paid" ? (
                  <span className="text-xs text-muted-foreground">
                    {row.payments > 1
                      ? `${row.payments} payments · last ${formatShortDate(row.on)}`
                      : `paid ${formatShortDate(row.on)}`}
                  </span>
                ) : (
                  <span
                    className={
                      row.overdue
                        ? "text-xs font-semibold text-destructive"
                        : "text-xs text-muted-foreground"
                    }
                  >
                    {row.overdue ? "overdue since" : "due"}{" "}
                    {formatShortDate(row.due)}
                    {row.estimate
                      ? ` · ~${formatEurosRounded(row.estimate.cents)} ${row.estimate.from === "last" ? "last time" : "usual"}`
                      : ""}
                  </span>
                )}
              </span>
              {row.kind === "paid" ? (
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <Check
                    size={16}
                    aria-hidden="true"
                    className="text-primary-text"
                  />
                  {formatEuros(row.amountCents)}
                </span>
              ) : (
                <PayBillButton
                  bill={{
                    billId: row.billId,
                    name: row.name,
                    due: cycles.get(row.billId) ?? row.due,
                    prefillCents: row.estimate?.cents ?? null,
                    today,
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
