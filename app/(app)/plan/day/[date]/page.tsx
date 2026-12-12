import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DayScreen } from "@/components/plan/day-screen";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";

export const metadata: Metadata = { title: "Day · Plan" };

/** A day's Day view (25b), from the month grid or < >. */
export default async function PlanDayPage({
  params,
}: PageProps<"/plan/day/[date]">) {
  const { date } = await params;
  const parsed = isoDateSchema.safeParse(date);
  if (
    !parsed.success ||
    parsed.data < "2000-01-01" ||
    parsed.data > "2100-12-31"
  )
    notFound();
  return <DayScreen date={parsed.data} />;
}
