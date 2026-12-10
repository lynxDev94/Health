import type { Metadata } from "next";

import { ComingSoon } from "@/components/money/coming-soon";
import { requireAppUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Charts · Money" };

export default async function MoneyChartsPage() {
  const user = await requireAppUser();
  return <ComingSoon user={user} title="Charts" />;
}
