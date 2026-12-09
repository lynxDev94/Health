import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ScreenHeader } from "@/components/food/close-link";
import { MealCard } from "@/components/food/meal-card";
import { NotFullyLoggedToggle } from "@/components/food/not-fully-logged-toggle";
import { Column, Columns } from "@/components/layout/columns";
import { ProgressBar } from "@/components/ui/progress-bar";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import {
  earliestLogDate,
  isLoggableDate,
  resolveViewDate,
} from "@/lib/food/dates";
import {
  getDayMeals,
  getIntakeRange,
  isDayNotFullyLogged,
} from "@/lib/food/queries";
import { formatNumber } from "@/lib/format-number";
import { getUserTargets } from "@/lib/profile/targets";
import { sumMacros } from "@/lib/rules/nutrition/day-totals";
import { averageIntake } from "@/lib/rules/nutrition/weekly-average";
import { percentOf } from "@/lib/rules/progress";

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

function dayLabel(date: IsoDate, today: IsoDate): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${date}T00:00:00Z`));
}

export default async function FoodLogPage({
  searchParams,
}: PageProps<"/food">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const params = await searchParams;
  const date = resolveViewDate(params.date, today);
  const notice =
    typeof params.notice === "string" ? NOTICES.get(params.notice) : undefined;
  const editable = isLoggableDate(date, today);

  const [meals, { targets }, notFullyLogged, week] = await Promise.all([
    getDayMeals(user.id, date),
    getUserTargets(user.id, today),
    isDayNotFullyLogged(user.id, date),
    getIntakeRange(user.id, addDays(date, -6), date),
  ]);
  const eaten = sumMacros(meals.map((meal) => meal.totals));
  const average = averageIntake(week);
  const previous = addDays(date, -1);
  const next = addDays(date, 1);

  return (
    <div className="flex flex-col gap-6">
      <ScreenHeader title="Food log" href="/" />

      <Columns>
        <Column className="lg:sticky lg:top-8">
          {notice ? (
            <p
              role="status"
              className="rounded-[14px] bg-surface px-3.5 py-3 text-sm"
            >
              {notice}
            </p>
          ) : null}

          <nav aria-label="Day" className="flex items-center justify-between">
            <Link
              href={`/food?date=${previous}`}
              aria-label="Previous day"
              className="flex size-11 items-center justify-center rounded-full bg-muted"
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </Link>
            <h2 className="font-display text-[22px] font-bold tracking-[0.04em] uppercase">
              <time dateTime={date}>{dayLabel(date, today)}</time>
            </h2>
            {date < today ? (
              <Link
                href={`/food?date=${next}`}
                aria-label="Next day"
                className="flex size-11 items-center justify-center rounded-full bg-muted"
              >
                <ChevronRight size={20} aria-hidden="true" />
              </Link>
            ) : (
              <span className="size-11" aria-hidden="true" />
            )}
          </nav>

          <section aria-label="Day totals" className="grid grid-cols-2 gap-3">
            <Total
              label="Eaten"
              value={`${formatNumber(Math.round(eaten.kcal))}${targets ? ` / ${formatNumber(targets.kcal)}` : ""}`}
              percent={targets ? percentOf(eaten.kcal, targets.kcal) : 0}
              tone="foreground"
            />
            <Total
              label="Protein"
              value={`${Math.round(eaten.protein)}${targets ? ` / ${targets.proteinG}` : ""} g`}
              percent={targets ? percentOf(eaten.protein, targets.proteinG) : 0}
              tone="primary"
            />
          </section>
          <p className="text-[13px] text-muted-foreground">
            {average.daysCounted > 0 && average.kcal !== null
              ? `7-day average: ${formatNumber(average.kcal)} kcal · ${average.protein} g protein over ${average.daysCounted} logged ${average.daysCounted === 1 ? "day" : "days"}.`
              : "No fully logged days in the last 7 yet."}
          </p>

          {editable ? (
            <Link
              href={`/food/new?date=${date}`}
              className="flex h-12 items-center justify-center gap-2 rounded-button bg-primary font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Plus size={18} aria-hidden="true" />
              Add food
              {date === today
                ? ""
                : ` to ${dayLabel(date, today).toLowerCase()}`}
            </Link>
          ) : null}
        </Column>
        <Column>
          {meals.length === 0 ? (
            <p className="rounded-[18px] bg-surface px-3.5 py-4 text-sm text-muted-foreground">
              Nothing logged for this day.
            </p>
          ) : (
            meals.map((meal) => (
              <MealCard
                key={meal.id}
                meal={meal}
                editable={editable}
                date={date}
                dateWindow={
                  editable ? { min: earliestLogDate(today), max: today } : null
                }
              />
            ))
          )}

          {editable ? (
            <NotFullyLoggedToggle date={date} checked={notFullyLogged} />
          ) : null}
        </Column>
      </Columns>
    </div>
  );
}

function Total({
  label,
  value,
  percent,
  tone,
}: {
  label: string;
  value: string;
  percent: number;
  tone: "foreground" | "primary";
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-[13px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold">{value}</span>
      </div>
      <ProgressBar percent={percent} label={`${label} vs target`} tone={tone} />
    </div>
  );
}
