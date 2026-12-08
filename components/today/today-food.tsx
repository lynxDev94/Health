import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { MealSummaryList } from "@/components/food/meal-summary-list";
import type { IsoDate } from "@/lib/dates/iso-date";
import { getDayMeals } from "@/lib/food/queries";

/**
 * Wide screens only: today's meals under the calorie card. The calorie card already
 * loads today's meals (cached per request), so this adds no query.
 */
export async function TodayFood({
  userId,
  today,
}: {
  userId: string;
  today: IsoDate;
}) {
  const meals = await getDayMeals(userId, today);

  return (
    <section
      aria-labelledby="today-food-title"
      className="hidden flex-col gap-1 rounded-card bg-surface p-4 lg:flex"
    >
      <div className="flex items-baseline justify-between">
        <h2
          id="today-food-title"
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          TODAY&apos;S FOOD
        </h2>
        <Link
          href="/food"
          className="flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-text"
        >
          Food log
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {meals.length === 0 ? (
        <p className="pb-1 text-sm text-muted-foreground">
          Nothing logged yet today.
        </p>
      ) : (
        <MealSummaryList meals={meals} />
      )}
    </section>
  );
}
