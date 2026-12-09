import { MEAL_TYPE_LABELS, type Meal } from "@/lib/food/constants";
import { formatNumber } from "@/lib/format";

/** Read-only list of a day's meals (no client JS): Today's food and Add food at lg. */
export function MealSummaryList({ meals }: { meals: readonly Meal[] }) {
  return (
    <ul>
      {meals.map((meal) => (
        <li
          key={meal.id}
          className="flex items-center gap-3 border-b border-border py-2.5 text-sm last:border-b-0"
        >
          <span className="w-20 shrink-0 text-[11px] font-bold tracking-[0.08em] text-muted-foreground uppercase">
            {MEAL_TYPE_LABELS[meal.mealType]}
          </span>
          <span className="line-clamp-2 min-w-0 flex-1 font-semibold break-words">
            {meal.name || meal.items.map((item) => item.name).join(", ")}
          </span>
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {formatNumber(Math.round(meal.totals.kcal))} kcal ·{" "}
            {Math.round(meal.totals.protein)} g
          </span>
        </li>
      ))}
    </ul>
  );
}
