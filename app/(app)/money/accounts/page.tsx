import type { Metadata } from "next";

import { AccountsEditor } from "@/components/money/accounts-editor";
import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { formatEurosRounded } from "@/lib/money/amount";
import { getMoneyAccounts } from "@/lib/money/goal-queries";
import { accountsNetWorth } from "@/lib/money/goal-view";

export const metadata: Metadata = { title: "Accounts · Money" };

/** Accounts behind Home's Net worth card. */
export default async function AccountsPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  const accounts = await getMoneyAccounts(user.id);
  const total = accountsNetWorth(accounts, today);

  return (
    <MoneyColumn>
      <FlowHeader title="Accounts" />
      {accounts.length > 0 ? (
        <p className="flex justify-between text-sm">
          <span className="text-muted-foreground">Net worth</span>
          <span className="font-bold">
            {total.totalCents < 0 ? "−" : ""}
            {formatEurosRounded(total.totalCents)}
          </span>
        </p>
      ) : null}
      <AccountsEditor
        accounts={accounts.map((account) => ({
          id: account.id,
          name: account.name,
          balanceCents: account.balances[0]?.balanceCents ?? null,
          asOf: account.balances[0]?.asOf ?? null,
        }))}
      />
    </MoneyColumn>
  );
}
