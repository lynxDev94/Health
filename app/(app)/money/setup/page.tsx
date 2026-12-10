import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { SetupForm } from "@/components/money/setup-form";
import { requireAppUser } from "@/lib/auth/session";
import { getMoneySettings } from "@/lib/money/queries";

export const metadata: Metadata = { title: "Set up · Money" };

/** First-time setup; Home sends here until it's done. */
export default async function MoneySetupPage() {
  const user = await requireAppUser();
  if (await getMoneySettings(user.id)) redirect("/money");
  return (
    <MoneyColumn>
      <FlowHeader title="Set up money" closeHref="/" />
      <SetupForm />
    </MoneyColumn>
  );
}
