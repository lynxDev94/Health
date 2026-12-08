import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Column, Columns } from "@/components/layout/columns";
import { CheckinCard } from "@/components/body/checkin-card";
import { GoalBar } from "@/components/body/goal-bar";
import { WeighInButton } from "@/components/body/weigh-in-button";
import { WeighInList } from "@/components/body/weigh-in-list";
import { WeightChart } from "@/components/body/weight-chart";
import { ScreenHeader } from "@/components/food/close-link";
import { requireAppUser } from "@/lib/auth/session";
import { getBodyOverview } from "@/lib/body/overview";
import type { IsoDate } from "@/lib/dates/iso-date";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { formatNumber } from "@/lib/format-number";
import { DIRECTION_LABELS, QUALITY_LABELS } from "@/lib/profile/options";
import { paceShort } from "@/lib/profile/pace-text";
import type { GoalProfile } from "@/lib/profile/types";
import { targetWeightOn } from "@/lib/rules/body/target-pace";

export const metadata: Metadata = { title: "Body & goals · Health" };

const CHART_WEEKS = 12;

const shortDate = (date: IsoDate) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  }).format(new Date(`${date}T00:00:00Z`));
const weekdayDate = (date: IsoDate) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  })
    .format(new Date(`${date}T00:00:00Z`))
    .toUpperCase();
const signed = (kg: number) =>
  `${kg > 0 ? "+" : kg < 0 ? "−" : "±"}${Math.abs(kg).toFixed(1)}`;

function goalSentence(profile: GoalProfile): string {
  const feel = profile.qualities.map((q) => QUALITY_LABELS[q].toLowerCase());
  const feelText =
    feel.length > 1
      ? `${feel.slice(0, -1).join(", ")} and ${feel.at(-1)}`
      : (feel[0] ?? "");
  const direction =
    profile.goalDirection === "lose"
      ? `Lose to ${profile.goalWeightKg} kg`
      : profile.goalDirection === "gain"
        ? `Build up to ${profile.goalWeightKg} kg`
        : `Stay around ${profile.goalWeightKg} kg`;
  return feelText ? `${direction}, feel ${feelText}` : direction;
}

export default async function BodyPage() {
  const user = await requireAppUser();
  const today = todayInZone(user.timezone);
  const { profile, weighIns, series, trend, targets, checkin } =
    await getBodyOverview(user.id, today);
  const latestWaist = [...weighIns].reverse().find((w) => w.waistCm !== null);
  const chartPoints = series.slice(-CHART_WEEKS);
  const goalKg = profile.goalWeightKg;
  const firstChart = chartPoints[0];
  const lastChart = chartPoints.at(-1);
  const target =
    trend && targets && goalKg !== null && firstChart && lastChart
      ? {
          from: targetWeightOn({
            start: trend.start,
            paceKgPerWeek: targets.paceKgPerWeek,
            goalKg,
            date: firstChart.date,
          }),
          to: targetWeightOn({
            start: trend.start,
            paceKgPerWeek: targets.paceKgPerWeek,
            goalKg,
            date: lastChart.date,
          }),
        }
      : null;

  return (
    <div className="flex flex-col gap-6">
      <ScreenHeader title="Body & goals" href="/" />

      <Columns>
        <Column>
          {trend ? (
            <section aria-label="Weight" className="flex flex-col gap-2.5">
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
                    LATEST · {weekdayDate(trend.latest.date)}
                  </div>
                  <div className="font-display text-[60px] leading-[0.9] font-extrabold">
                    {trend.latest.weightKg}
                    <span className="text-2xl text-muted-foreground"> KG</span>
                  </div>
                </div>
                <div className="text-right text-[13px] leading-normal">
                  {trend.weekChangeKg !== null ? (
                    <div className="font-bold text-primary-text">
                      {signed(trend.weekChangeKg)} this week
                    </div>
                  ) : null}
                  <div className="text-muted-foreground">
                    {signed(trend.sinceStartKg)} since start
                  </div>
                </div>
              </div>
              {goalKg !== null && trend.start.weightKg !== goalKg ? (
                <GoalBar
                  startKg={trend.start.weightKg}
                  currentKg={trend.latest.weightKg}
                  goalKg={goalKg}
                />
              ) : null}
            </section>
          ) : null}

          <section
            aria-labelledby="weigh-ins-title"
            className="flex flex-col gap-2 rounded-[18px] bg-surface p-4"
          >
            <div className="flex items-baseline justify-between">
              <h2
                id="weigh-ins-title"
                className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
              >
                WEEKLY WEIGH-INS
              </h2>
              {target ? (
                <span className="text-[11px] text-muted-foreground">
                  - - target pace
                </span>
              ) : null}
            </div>
            {firstChart && lastChart ? (
              <>
                <WeightChart
                  points={chartPoints}
                  target={target}
                  label={`Weight from ${firstChart.weightKg} to ${lastChart.weightKg} kg over ${chartPoints.length} weeks${target ? `; target pace ${target.to} kg` : ""}.`}
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>
                    {shortDate(firstChart.date)} · {firstChart.weightKg}
                  </span>
                  <span>
                    {shortDate(lastChart.date)} · {lastChart.weightKg}
                  </span>
                </div>
              </>
            ) : (
              <p className="py-4 text-sm text-muted-foreground">
                No weigh-ins yet. Weigh in once a week, same morning, before
                breakfast.
              </p>
            )}
            <WeighInButton
              today={today}
              lastKg={trend?.latest.weightKg ?? null}
              label="Log this week's weight"
              className="h-11.5 rounded-xl bg-primary text-sm font-bold text-primary-foreground"
            />
            {latestWaist ? (
              <p className="text-xs text-muted-foreground">
                Waist {latestWaist.waistCm} cm ({shortDate(latestWaist.date)})
              </p>
            ) : null}
          </section>

          {checkin && targets ? (
            <CheckinCard checkin={checkin} kcal={targets.kcal} />
          ) : null}
        </Column>
        <Column>
          <section
            aria-labelledby="goals-title"
            className="flex flex-col gap-2.5 rounded-[18px] bg-surface p-4"
          >
            <div className="flex items-center justify-between">
              <h2
                id="goals-title"
                className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
              >
                MY GOALS
              </h2>
              <Link
                href="/body/edit"
                className="flex h-11 items-center rounded-xl border border-track px-3 text-xs font-semibold hover:bg-muted"
              >
                Edit
              </Link>
            </div>
            {profile.goalDirection && goalKg !== null ? (
              <p className="text-[15px] font-semibold">
                {goalSentence(profile)}
              </p>
            ) : null}
            {profile.qualities.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {profile.qualities.map((q) => (
                  <li
                    key={q}
                    className="rounded-[10px] bg-muted px-2.5 py-1 text-xs font-semibold"
                  >
                    {QUALITY_LABELS[q]}
                  </li>
                ))}
              </ul>
            ) : null}
            {profile.goalContext ? (
              <p className="text-[13px] leading-snug text-muted-foreground">
                {profile.goalContext}
              </p>
            ) : null}
            {targets && profile.goalDirection ? (
              <dl className="grid grid-cols-3 gap-2 border-t border-border pt-2.5">
                <Stat label="CALORIES" value={formatNumber(targets.kcal)} />
                <Stat label="PROTEIN" value={`${targets.proteinG} g`} />
                <Stat
                  label={profile.goalDirection === "maintain" ? "GOAL" : "PACE"}
                  value={
                    profile.goalDirection === "maintain"
                      ? DIRECTION_LABELS.maintain
                      : paceShort(profile.goalDirection, targets.paceKgPerWeek)
                  }
                />
              </dl>
            ) : null}
          </section>

          {weighIns.length ? (
            <section
              aria-labelledby="history-title"
              className="flex flex-col gap-2"
            >
              <h2
                id="history-title"
                className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
              >
                RECENT WEIGH-INS
              </h2>
              <WeighInList rows={weighIns.slice(-5).reverse()} />
            </section>
          ) : null}

          <div
            aria-disabled="true"
            className="flex min-h-11 items-center gap-3 rounded-2xl border-2 border-track px-3.5 py-2.5 text-muted-foreground"
          >
            <span className="flex-1 text-sm font-semibold">
              Ask coach if my plan fits these goals
            </span>
            <span className="text-xs">Coming soon</span>
            <ChevronRight size={18} aria-hidden="true" />
          </div>
        </Column>
      </Columns>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-bold tracking-[0.08em] text-muted-foreground">
        {label}
      </dt>
      <dd className="text-[15px] font-bold">{value}</dd>
    </div>
  );
}
