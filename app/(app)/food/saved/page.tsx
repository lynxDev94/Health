import type { Metadata } from "next";

import { ScreenHeader } from "@/components/food/close-link";
import { SavedMealRow } from "@/components/food/saved-meal-row";
import { requireAppUser } from "@/lib/auth/session";
import { MAX_SAVED_MEALS } from "@/lib/food/constants";
import { getSavedMeals } from "@/lib/food/queries";

export const metadata: Metadata = { title: "Saved meals · Health" };

export default async function SavedMealsPage() {
  const user = await requireAppUser();
  const saved = await getSavedMeals(user.id, MAX_SAVED_MEALS);

  return (
    <div className="flex flex-col gap-3.5">
      <ScreenHeader title="Saved meals" href="/food/new" />
      {saved.length === 0 ? (
        <p className="rounded-[18px] bg-surface px-3.5 py-4 text-sm text-muted-foreground">
          No saved meals yet. Tick &ldquo;Save as a meal&rdquo; on the check
          screen when you log one.
        </p>
      ) : (
        <ul className="rounded-[18px] bg-surface px-3.5 py-0.5">
          {saved.map((meal) => (
            <SavedMealRow key={meal.id} meal={meal} />
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Up to {MAX_SAVED_MEALS} saved meals. &ldquo;Log&rdquo; opens it to
        adjust before saving.
      </p>
    </div>
  );
}
