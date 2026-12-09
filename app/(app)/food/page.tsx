import type { Metadata } from "next";

import { ScreenHeader } from "@/components/food/close-link";
import { FoodDayView } from "@/components/food/food-day-view";
import { FoodLogTabs } from "@/components/food/food-log-tabs";
import { FoodTrends } from "@/components/food/food-trends";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { resolveViewDate } from "@/lib/food/dates";
import { TREND_RANGES, type TrendRange } from "@/lib/rules/nutrition/trends";

export const metadata: Metadata = { title: "Food log · Health" };

const NOTICES = new Map([
  [
    "saved-full",
    "Logged, but not saved as a meal: you have 50 saved meals. Delete one first.",
  ],
  [
    "not-saved",
    "Logged, but saving it as a meal didn't work. Try again later.",
  ],
]);

function trendRangeFrom(value: unknown): TrendRange {
  return TREND_RANGES.find((range) => range === value) ?? "week";
}

export default async function FoodLogPage({
  searchParams,
}: PageProps<"/food">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const params = await searchParams;
  const trends = params.view === "trends";

  return (
    <div className="flex flex-col gap-6">
      <ScreenHeader title="Food log" href="/" />
      <FoodLogTabs active={trends ? "trends" : "day"} />
      {trends ? (
        <FoodTrends
          user={user}
          today={today}
          range={trendRangeFrom(params.range)}
        />
      ) : (
        <FoodDayView
          user={user}
          today={today}
          date={resolveViewDate(params.date, today)}
          notice={
            typeof params.notice === "string"
              ? NOTICES.get(params.notice)
              : undefined
          }
        />
      )}
    </div>
  );
}
