import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AddFood } from "@/components/food/add-food";
import { ScreenHeader } from "@/components/food/close-link";
import { IntakeStrip } from "@/components/food/intake-strip";
import { MealSummaryList } from "@/components/food/meal-summary-list";
import { Column, Columns } from "@/components/layout/columns";
import { requireAppUser } from "@/lib/auth/session";
import { addDays } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import { earliestLogDate, resolveLogDate } from "@/lib/food/dates";
import { defaultMealType, hourInZone } from "@/lib/food/meal-type";
import { getDayMeals, getDayTotals, getSavedMeals } from "@/lib/food/queries";
import { mealTypeSchema } from "@/lib/food/schema";
import { getUserTargets } from "@/lib/profile/targets";

export const metadata: Metadata = { title: "Add food · Health" };

export default async function AddFoodPage({
  searchParams,
}: PageProps<"/food/new">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const params = await searchParams;
  const date = resolveLogDate(params.date, today);
  const requestedMeal = mealTypeSchema.safeParse(params.meal);
  const mealType = requestedMeal.success
    ? requestedMeal.data
    : date === today
      ? defaultMealType(hourInZone(user.timezone), user.dayStartHour)
      : "dinner";

  // getDayTotals reads the day's meals (cached), so the wide-screen list adds no query.
  const [{ targets }, eaten, meals, saved] = await Promise.all([
    getUserTargets(user.id, today),
    getDayTotals(user.id, date),
    getDayMeals(user.id, date),
    getSavedMeals(user.id, 5),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <ScreenHeader
        title="Add food"
        href="/"
        icon="close"
        action={
          <Link
            href="/food"
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-muted px-3 text-sm font-semibold"
          >
            <ClipboardList size={16} aria-hidden="true" />
            Food log
          </Link>
        }
      />
      <Columns className="lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Column>
          <IntakeStrip
            kcalLeft={targets ? targets.kcal - eaten.kcal : null}
            proteinLeft={targets ? targets.proteinG - eaten.protein : null}
          />
          <AddFood
            userId={user.id}
            date={date}
            today={today}
            yesterday={addDays(today, -1)}
            earliest={earliestLogDate(today)}
            mealType={mealType}
            saved={saved}
          />
        </Column>
        <section
          aria-labelledby="logged-title"
          className="hidden flex-col gap-3 lg:sticky lg:top-8 lg:flex"
        >
          <h2
            id="logged-title"
            className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
          >
            LOGGED SO FAR
          </h2>
          {meals.length === 0 ? (
            <p className="rounded-[18px] bg-surface px-3.5 py-4 text-sm text-muted-foreground">
              Nothing logged for this day yet.
            </p>
          ) : (
            <div className="rounded-[18px] bg-surface px-3.5 py-1">
              <MealSummaryList meals={meals} />
            </div>
          )}
        </section>
      </Columns>
    </div>
  );
}
