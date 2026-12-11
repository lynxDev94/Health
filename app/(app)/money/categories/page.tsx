import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CategoryEditor } from "@/components/money/category-editor";
import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getMoneyOverview } from "@/lib/money/overview";
import { getPeriodSpend } from "@/lib/money/queries";

export const metadata: Metadata = { title: "Categories · Money" };

/** Categories (23d): order, rename, recolour, limit, delete. */
export default async function CategoriesPage() {
  const user = await requireAppUser();
  const overview = await getMoneyOverview(user.id, userToday(user));
  if (!overview) redirect("/money/setup");
  const start = overview.current?.period.startDate ?? null;
  // The current period is the latest one, so everything since its start is in it.
  const totals = start ? await getPeriodSpend(start) : [];
  const counts = new Map<string, number>();
  for (const total of totals)
    counts.set(
      total.categoryId,
      (counts.get(total.categoryId) ?? 0) + total.expenses,
    );

  return (
    <MoneyColumn>
      <FlowHeader title="Categories" />
      <CategoryEditor
        categories={overview.categories.map((category) => ({
          ...category,
          countThisPeriod: counts.get(category.id) ?? 0,
        }))}
      />
    </MoneyColumn>
  );
}
