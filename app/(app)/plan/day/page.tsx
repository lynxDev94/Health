import type { Metadata } from "next";

import { DayScreen } from "@/components/plan/day-screen";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";

export const metadata: Metadata = { title: "Day · Plan" };

/** The nav's Day: today's Day view. */
export default async function PlanTodayPage() {
  const user = await requireAppUser();
  return <DayScreen date={userToday(user)} />;
}
