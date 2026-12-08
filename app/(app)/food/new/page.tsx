import type { Metadata } from "next";

import { AddFood } from "@/components/food/add-food";
import { ScreenHeader } from "@/components/food/close-link";
import { IntakeStrip } from "@/components/food/intake-strip";
import { requireAppUser } from "@/lib/auth/session";
import { addDays } from "@/lib/dates/iso-date-math";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { earliestLogDate, resolveLogDate } from "@/lib/food/dates";
import { defaultMealType, hourInZone } from "@/lib/food/meal-type";
import { getDayTotals, getSavedMeals } from "@/lib/food/queries";
import { mealTypeSchema } from "@/lib/food/schema";
import { getUserTargets } from "@/lib/profile/targets";

export const metadata: Metadata = { title: "Add food · Health" };

export default async function AddFoodPage({
  searchParams,
}: PageProps<"/food/new">) {
  const user = await requireAppUser();
  const today = todayInZone(user.timezone);
  const params = await searchParams;
  const date = resolveLogDate(params.date, today);
  const requestedMeal = mealTypeSchema.safeParse(params.meal);
  const mealType = requestedMeal.success
    ? requestedMeal.data
    : date === today
      ? defaultMealType(hourInZone(user.timezone))
      : "dinner";

  const [{ targets }, eaten, saved] = await Promise.all([
    getUserTargets(user.id, today),
    getDayTotals(user.id, date),
    getSavedMeals(user.id, 5),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <ScreenHeader title="Add food" href="/" icon="close" />
      <IntakeStrip
        kcalLeft={targets ? targets.kcal - eaten.kcal : null}
        proteinLeft={targets ? targets.proteinG - eaten.protein : null}
      />
      <AddFood
        date={date}
        today={today}
        yesterday={addDays(today, -1)}
        earliest={earliestLogDate(today)}
        mealType={mealType}
        saved={saved}
      />
    </div>
  );
}
